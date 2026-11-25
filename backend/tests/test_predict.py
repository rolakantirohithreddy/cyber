"""Tests for network-flow prediction, request validation, and ML model inference."""

import json
from datetime import datetime
from pathlib import Path
from uuid import UUID

import pytest
from starlette.testclient import TestClient

from app.main import app
from app.routers.testing import PRESETS
from app.services.ml_model import inference
from app.services.ml_model.inference import FEATURE_COLUMNS, STAGE2_LABEL_MAPPING
from app.services.ml_model.model_manager import FeatureValidationError

VALID_PREDICTIONS = set(STAGE2_LABEL_MAPPING.values()) | {"Benign"}

# 4-feature incomplete flow from legacy tests to test strict rejection
INCOMPLETE_FLOW = {"Rate": 10000.0, "syn_count": 500.0, "syn_flag_number": 1.0, "Protocol Type": 6.0}

BENIGN_SAMPLE_PATH = Path(__file__).parent / "benign_sample.json"
with open(BENIGN_SAMPLE_PATH) as f:
    BENIGN_SAMPLE = json.load(f)

# Authoritative 39-feature attack preset
ATTACK_SAMPLE = PRESETS[1]["features"]


def test_predict_returns_expected_shape_and_latency(analyst_headers: dict[str, str]) -> None:
    """Verify a valid 39-feature flow returns a prediction, explanation, and metadata."""
    with TestClient(app) as client:
        response = client.post("/predict", json=ATTACK_SAMPLE, headers=analyst_headers)

    assert response.status_code == 200
    payload = response.json()
    assert set(payload) == {
        "prediction",
        "confidence",
        "top_features",
        "latency_ms",
        "request_id",
        "timestamp",
    }
    assert payload["prediction"] in VALID_PREDICTIONS
    assert 0.0 <= payload["confidence"] <= 1.0
    assert payload["latency_ms"] > 0.0
    assert 0 <= len(payload["top_features"]) <= 5
    for feature in payload["top_features"]:
        assert {"feature", "value", "shap_value", "direction"}.issubset(set(feature))
        assert feature["feature"] in FEATURE_COLUMNS
        assert feature["direction"] in {"increases risk", "decreases risk"}
    UUID(payload["request_id"])
    assert datetime.fromisoformat(payload["timestamp"])
    assert response.headers["X-Request-ID"] == payload["request_id"]


def test_predict_benign_input(analyst_headers: dict[str, str]) -> None:
    """Verify benign-like flow returns prediction='Benign' with empty top_features."""
    with TestClient(app) as client:
        response = client.post("/predict", json=BENIGN_SAMPLE, headers=analyst_headers)

    assert response.status_code == 200
    payload = response.json()
    assert payload["prediction"] == "Benign"
    assert payload["top_features"] == []
    assert 0.0 <= payload["confidence"] <= 1.0


def test_predict_attack_input(analyst_headers: dict[str, str]) -> None:
    """Verify attack flow returns attack class with top_features."""
    with TestClient(app) as client:
        response = client.post("/predict", json=ATTACK_SAMPLE, headers=analyst_headers)

    assert response.status_code == 200
    payload = response.json()
    assert payload["prediction"] in STAGE2_LABEL_MAPPING.values()
    assert len(payload["top_features"]) > 0
    assert 0.0 <= payload["confidence"] <= 1.0


def test_direct_inference_predict_contracts() -> None:
    """Directly test inference.predict() for both benign and attack inputs."""
    benign_res = inference.predict(BENIGN_SAMPLE)
    assert benign_res["prediction"] == "Benign"
    assert benign_res["top_features"] == []
    assert isinstance(benign_res["confidence"], float)

    attack_res = inference.predict(ATTACK_SAMPLE)
    assert attack_res["prediction"] in STAGE2_LABEL_MAPPING.values()
    assert 1 <= len(attack_res["top_features"]) <= 5
    for item in attack_res["top_features"]:
        assert item["feature"] in FEATURE_COLUMNS
        assert isinstance(item["value"], float)
        assert isinstance(item["shap_value"], float)
        assert item["direction"] in {"increases risk", "decreases risk"}


def test_predict_rejects_missing_required_features(analyst_headers: dict[str, str]) -> None:
    """Verify strict schema rejects incomplete flow and never silently defaults missing features to zero."""
    with TestClient(app) as client:
        response = client.post("/predict", json=INCOMPLETE_FLOW, headers=analyst_headers)

    assert response.status_code == 422
    assert "missing" in response.json()["detail"].lower()

    # Direct inference call raises FeatureValidationError
    with pytest.raises(FeatureValidationError):
        inference.predict(INCOMPLETE_FLOW, strict=True)


def test_predict_rejects_nan_and_inf(analyst_headers: dict[str, str]) -> None:
    """Verify NaN and Inf values are strictly rejected."""
    bad_sample = dict(BENIGN_SAMPLE)
    bad_sample["Rate"] = float("nan")

    # Direct inference validator rejection
    with pytest.raises(FeatureValidationError):
        inference.predict(bad_sample)

    # HTTP client raw string rejection
    with TestClient(app) as client:
        response = client.post(
            "/predict",
            content='{"Rate": NaN}',
            headers={**analyst_headers, "Content-Type": "application/json"},
        )
    assert response.status_code == 422


def test_predict_rejects_empty_feature_map(analyst_headers: dict[str, str]) -> None:
    """Return a helpful 422 response when no flow features are provided."""
    with TestClient(app) as client:
        response = client.post("/predict", json={}, headers=analyst_headers)

    assert response.status_code == 422
    assert "at least one" in response.json()["detail"].lower()


def test_predict_rejects_wrong_feature_type(analyst_headers: dict[str, str]) -> None:
    """Return a 422 response instead of crashing on nonnumeric features."""
    with TestClient(app) as client:
        response = client.post("/predict", json={"packet_rate": "fast"}, headers=analyst_headers)

    assert response.status_code == 422
    assert "must be a number" in response.json()["detail"].lower()
