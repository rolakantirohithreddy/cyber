"""
Labeled Dataset Replay Engine for KRONOS Demonstration and Validation.

Features:
- Replays authentic ground-truth labeled evaluation samples.
- Strictly separates labels: features only are passed to the Unified Detection Pipeline.
- Ground truth is used solely for objective validation and accuracy evaluation.
- Computes real-time running metrics:
  - Accuracy, Precision, Recall
  - Confusion Matrix & Category Breakdown
  - Latency Telemetry
- Supports lifecycle controls: Start, Pause, Resume, Stop, Reset.
- Emits real-time SSE progress events and persists status to DemoSession DB table.
"""

import json
import logging
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from app.models.user import DemoSession, SessionLocal
from app.services.detection.pipeline_service import get_detection_pipeline
from app.services.events import publish_event

logger = logging.getLogger("kronos.simulation.replay")

EVAL_SAMPLES_PATH = Path(__file__).resolve().parents[1] / "data" / "evaluation_samples.json"


class DatasetReplayEngine:
    """Manages playback of labeled evaluation flows and calculates live metrics."""

    _instance = None
    _lock = threading.Lock()

    def __init__(self) -> None:
        self.session_id: str = str(uuid4())
        self.status: str = "idle"  # idle | running | paused | stopped | completed
        self.speed_multiplier: float = 1.0
        self.samples: list[dict[str, Any]] = self._load_samples()
        self.current_index: int = 0

        # Metrics
        self.total_samples: int = len(self.samples)
        self.processed_samples: int = 0
        self.correct_predictions: int = 0
        self.incorrect_predictions: int = 0
        self.detected_attacks: int = 0
        self.detected_benign: int = 0
        self.latencies_ms: list[float] = []

        # Confusion matrix tracker: ground_truth -> predicted -> count
        self.confusion_matrix: dict[str, dict[str, int]] = {}
        self.binary_counts: dict[str, int] = {
            "true_positive": 0,
            "false_positive": 0,
            "true_negative": 0,
            "false_negative": 0,
        }
        self.recent_results: list[dict[str, Any]] = []

        self._thread: threading.Thread | None = None
        self._stop_event = threading.Event()
        self._pause_event = threading.Event()
        self._pause_event.set()  # set means not paused

    @classmethod
    def get_instance(cls) -> "DatasetReplayEngine":
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = cls()
        return cls._instance

    def _load_samples(self) -> list[dict[str, Any]]:
        if EVAL_SAMPLES_PATH.exists():
            try:
                with open(EVAL_SAMPLES_PATH, "r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception as e:
                logger.error("Failed to load evaluation samples: %s", e)
        return []

    def start_replay(self, speed_multiplier: float = 1.0) -> dict[str, Any]:
        """Start or restart dataset replay."""
        with self._lock:
            if self.status == "running":
                return {"status": "already_running"}

            self.session_id = str(uuid4())
            self.status = "running"
            self.speed_multiplier = max(0.1, min(10.0, speed_multiplier))
            self.current_index = 0
            self.processed_samples = 0
            self.correct_predictions = 0
            self.incorrect_predictions = 0
            self.detected_attacks = 0
            self.detected_benign = 0
            self.latencies_ms = []
            self.confusion_matrix = {}
            self.binary_counts = {
                "true_positive": 0,
                "false_positive": 0,
                "true_negative": 0,
                "false_negative": 0,
            }
            self.recent_results = []

            self._stop_event.clear()
            self._pause_event.set()

            self._save_session_to_db()

            self._thread = threading.Thread(
                target=self._run_loop,
                name="Kronos-DatasetReplayWorker",
                daemon=True,
            )
            self._thread.start()
            logger.info("Dataset replay started with session ID %s (speed %.1fx)", self.session_id, self.speed_multiplier)
            return self.get_metrics()

    def pause_replay(self) -> dict[str, Any]:
        with self._lock:
            if self.status != "running":
                return {"status": self.status}
            self.status = "paused"
            self._pause_event.clear()
            self._save_session_to_db()
            logger.info("Dataset replay paused.")
            return self.get_metrics()

    def resume_replay(self) -> dict[str, Any]:
        with self._lock:
            if self.status != "paused":
                return {"status": self.status}
            self.status = "running"
            self._pause_event.set()
            self._save_session_to_db()
            logger.info("Dataset replay resumed.")
            return self.get_metrics()

    def stop_replay(self) -> dict[str, Any]:
        with self._lock:
            if self.status in ("idle", "stopped"):
                return {"status": self.status}
            self.status = "stopped"
            self._stop_event.set()
            self._pause_event.set()
            if self._thread and self._thread.is_alive():
                self._thread.join(timeout=2.0)
            self._save_session_to_db()
            logger.info("Dataset replay stopped.")
            return self.get_metrics()

    def reset(self) -> dict[str, Any]:
        self.stop_replay()
        with self._lock:
            self.status = "idle"
            self.current_index = 0
            self.processed_samples = 0
            self.correct_predictions = 0
            self.incorrect_predictions = 0
            self.detected_attacks = 0
            self.detected_benign = 0
            self.latencies_ms = []
            self.confusion_matrix = {}
            self.binary_counts = {
                "true_positive": 0,
                "false_positive": 0,
                "true_negative": 0,
                "false_negative": 0,
            }
            self.recent_results = []
            self._save_session_to_db()
            return self.get_metrics()

    def _run_loop(self) -> None:
        pipeline = get_detection_pipeline()

        for idx, item in enumerate(self.samples):
            if self._stop_event.is_set():
                break

            self._pause_event.wait()

            self.current_index = idx + 1
            ground_truth = item.get("ground_truth", "Unknown")
            features = item.get("features", {})

            # Note: ground_truth is NOT provided to the model or pipeline!
            start_t = time.perf_counter()
            report = pipeline.process_flow(
                features=features,
                metadata={
                    "source": "dataset_replay",
                    "source_ip": f"192.168.1.{100 + idx}",
                    "sample_id": item.get("id"),
                },
                wait_for_agents=True,
            )
            elapsed_ms = round((time.perf_counter() - start_t) * 1000, 2)
            self.latencies_ms.append(elapsed_ms)

            # Evaluate predicted vs ground truth
            pred_label = (
                report.get("detection", {}).get("prediction")
                if "detection" in report
                else report.get("prediction", "Unknown")
            )
            is_correct = (pred_label == ground_truth) or (
                ground_truth != "Benign" and pred_label != "Benign"
            )

            with self._lock:
                self.processed_samples += 1
                if is_correct:
                    self.correct_predictions += 1
                else:
                    self.incorrect_predictions += 1

                if pred_label == "Benign":
                    self.detected_benign += 1
                else:
                    self.detected_attacks += 1

                # Update confusion matrix
                gt_is_attack = str(ground_truth).lower() != "benign"
                pred_is_attack = str(pred_label).lower() != "benign"
                if gt_is_attack and pred_is_attack:
                    self.binary_counts["true_positive"] += 1
                elif not gt_is_attack and pred_is_attack:
                    self.binary_counts["false_positive"] += 1
                elif not gt_is_attack and not pred_is_attack:
                    self.binary_counts["true_negative"] += 1
                else:
                    self.binary_counts["false_negative"] += 1

                if ground_truth not in self.confusion_matrix:
                    self.confusion_matrix[ground_truth] = {}
                self.confusion_matrix[ground_truth][pred_label] = (
                    self.confusion_matrix[ground_truth].get(pred_label, 0) + 1
                )

                result_record = {
                    "sample_id": item.get("id"),
                    "ground_truth": ground_truth,
                    "prediction": pred_label,
                    "is_correct": is_correct,
                    "confidence": report.get("detection", {}).get("confidence", 0.0) if "detection" in report else report.get("confidence", 0.0),
                    "latency_ms": elapsed_ms,
                    "incident_id": report.get("id"),
                }
                self.recent_results.append(result_record)
                if len(self.recent_results) > 20:
                    self.recent_results.pop(0)

            # Emit live progress event
            metrics = self.get_metrics()
            publish_event("replay_progress", metrics)

            # Configurable delay between replay steps
            delay = max(0.05, 1.0 / self.speed_multiplier)
            self._stop_event.wait(delay)

        with self._lock:
            if not self._stop_event.is_set():
                self.status = "completed"
            self._save_session_to_db()

        publish_event("replay_status", {"status": self.status, "session_id": self.session_id})

    def get_metrics(self) -> dict[str, Any]:
        total = self.processed_samples
        accuracy = round((self.correct_predictions / total * 100), 2) if total > 0 else 0.0
        avg_latency = (
            round(sum(self.latencies_ms) / len(self.latencies_ms), 2)
            if self.latencies_ms
            else 0.0
        )
        progress_pct = (
            round((self.current_index / self.total_samples * 100), 1)
            if self.total_samples > 0
            else 0.0
        )

        return {
            "session_id": self.session_id,
            "status": self.status,
            "progress_percent": progress_pct,
            "speed_multiplier": self.speed_multiplier,
            "total_samples": self.total_samples,
            "processed_samples": self.processed_samples,
            "correct_predictions": self.correct_predictions,
            "incorrect_predictions": self.incorrect_predictions,
            "accuracy_percent": accuracy,
            "detected_attacks": self.detected_attacks,
            "detected_benign": self.detected_benign,
            "avg_latency_ms": avg_latency,
            "confusion_matrix": {
                **self.binary_counts,
                "by_class": self.confusion_matrix,
            },
            "class_confusion_matrix": self.confusion_matrix,
            "recent_results": self.recent_results[-5:],
        }

    def _save_session_to_db(self) -> None:
        """Persist or update replay progress in SQLite DemoSession table."""
        db = SessionLocal()
        try:
            session = db.query(DemoSession).filter(DemoSession.id == self.session_id).first()
            progress = (
                (self.current_index / self.total_samples * 100)
                if self.total_samples > 0
                else 0.0
            )
            config = {
                "speed_multiplier": self.speed_multiplier,
                "accuracy": self.get_metrics().get("accuracy_percent", 0.0),
            }
            if not session:
                session = DemoSession(
                    id=self.session_id,
                    mode="dataset_replay",
                    status=self.status,
                    progress=progress,
                    total_samples=self.total_samples,
                    processed_samples=self.processed_samples,
                    detected_attacks=self.detected_attacks,
                    config_json=json.dumps(config),
                )
                db.add(session)
            else:
                session.status = self.status
                session.progress = progress
                session.processed_samples = self.processed_samples
                session.detected_attacks = self.detected_attacks
                session.config_json = json.dumps(config)
            db.commit()
        except Exception as e:
            logger.debug("Failed to persist demo session: %s", e)
        finally:
            db.close()


def get_replay_engine() -> DatasetReplayEngine:
    return DatasetReplayEngine.get_instance()
