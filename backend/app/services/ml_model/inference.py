"""Inference wrapper module maintaining backward compatibility while delegating
to the centralized, production-quality ModelManager.
"""

from __future__ import annotations

import logging
from typing import Any

from app.services.ml_model.model_manager import (
    FeatureValidationError,
    ModelManager,
    ModelNotReadyError,
)

logger = logging.getLogger("kronos.inference")

# Initialize singleton
_manager = ModelManager.get_instance()

# Exported schema constants for backward compatibility
FEATURE_COLUMNS: list[str] = _manager.feature_columns
LABEL_MAPPING: dict[int, str] = _manager.label_mapping
STAGE2_LABEL_MAPPING: dict[int, str] = _manager.stage2_label_mapping
SCALER = _manager.scaler
STAGE1_MODEL = _manager.stage1_calibrated
STAGE2_MODEL = _manager.stage2_model


def get_model_manager() -> ModelManager:
    """Return the active ModelManager instance."""
    return ModelManager.get_instance()


def predict(
    sample: dict[str, Any],
    strict: bool = True,
    explain: bool = True,
    run_shap: bool | None = None,
    input_source: str = "api",
) -> dict[str, Any]:
    """Execute prediction using the centralized ModelManager.

    Args:
        sample: dict mapping feature names to numerical values.
        strict: if True (default), strictly requires all 39 features.
                if False, allows legacy fallback with logged warning for backward compatibility.
        explain: whether to compute SHAP explanations.
        run_shap: alias for explain.
        input_source: tag indicating input source.

    Returns:
        Structured prediction dict matching KRONOS schema.
    """
    if run_shap is not None:
        explain = run_shap

    manager = get_model_manager()

    if not strict and isinstance(sample, dict):
        missing = [col for col in manager.feature_columns if col not in sample]
        if missing:
            logger.warning(
                "Legacy non-strict inference called with %d missing features (using training baseline mean, not zero): %s",
                len(missing),
                missing[:5],
            )
            # Create a completed copy using training mean baseline
            completed_sample = {col: sample.get(col, float(manager.training_means[i])) for i, col in enumerate(manager.feature_columns)}
            result = manager.predict(completed_sample, explain=explain, input_source=input_source)
            result["legacy_compatibility_used"] = True
            return result

    # Standard strict execution
    return manager.predict(sample, explain=explain, input_source=input_source)
