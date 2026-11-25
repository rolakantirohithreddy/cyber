"""
app/services/detection/pipeline_service.py

Unified Detection & Incident Processing Pipeline for KRONOS.

Serves as the single authoritative detection engine for all traffic sources:
- Live passive wire monitoring (monitoring.py)
- Direct prediction API (routers/predict.py)
- Virtual IoT Laboratory & Simulation (simulation/)
- Dataset Replay (demo & evaluation)
- Offline PCAP Analysis
- Manual Test Panel

Architecture & Flow:
1. Feature Extraction & Strict Schema Validation (39 features, NaN/Inf checks)
2. Fast ML Detection: Stage 1 Binary + Stage 2 Multiclass + Uncertainty Assessment
3. Fast Path vs Escalation Path:
   - Benign flows: Logged to TrafficSample (telemetry/analytics), SSE event emitted, no agent overhead.
   - Attack flows:
     - Synchronous (wait_for_agents=True): Immediate SHAP explainability + Multi-Agent Orchestrator + Safety Validation + Persistence.
     - Asynchronous (wait_for_agents=False): Fast detection returned immediately; attack enqueued into bounded background queue for asynchronous SHAP explainability + Multi-Agent Orchestrator + Persistence.
4. Cooldown & Deduplication: Prevents pipeline flooding on repeated attacks from the same source.
"""

import atexit
import logging
import queue
import threading
import time
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from app.agents.orchestrator import run_pipeline
from app.models.user import IncidentRecord, SessionLocal, TrafficSample
from app.services.events import publish_event
from app.services.incident_service import save_incident
from app.services.ml_model import inference

logger = logging.getLogger("kronos.detection_pipeline")

# Bounded queue size for asynchronous agent analysis
DEFAULT_QUEUE_MAXSIZE = 500
COOLDOWN_WINDOW_SECONDS = 30.0


class DetectionPipelineService:
    """
    Centralized detection and incident response pipeline service.
    Singleton service managing model inference, agent escalation, and background queues.
    """

    _instance = None
    _singleton_lock = threading.Lock()

    def __init__(self, queue_maxsize: int = DEFAULT_QUEUE_MAXSIZE) -> None:
        self.queue_maxsize = queue_maxsize
        self._queue: queue.Queue[dict[str, Any]] = queue.Queue(maxsize=queue_maxsize)
        self._stop_event = threading.Event()
        self._worker_thread: threading.Thread | None = None

        # Statistics & telemetry
        self._stats_lock = threading.Lock()
        self._total_processed: int = 0
        self._attacks_detected: int = 0
        self._benign_flows: int = 0
        self._agent_runs_completed: int = 0
        self._agent_runs_dropped: int = 0

        # In-memory cooldown cache: (source_ip, attack_type) -> last_queued_monotonic
        self._cooldown_lock = threading.Lock()
        self._cooldown_cache: dict[tuple[str, str], float] = {}

        self._start_worker()

    @classmethod
    def get_instance(cls) -> "DetectionPipelineService":
        if cls._instance is None:
            with cls._singleton_lock:
                if cls._instance is None:
                    cls._instance = cls()
        return cls._instance

    def _start_worker(self) -> None:
        """Start the background worker thread for asynchronous multi-agent processing."""
        self._stop_event.clear()
        self._worker_thread = threading.Thread(
            target=self._worker_loop,
            name="Kronos-Detection-AgentWorker",
            daemon=True,
        )
        self._worker_thread.start()
        logger.info("Unified Detection Pipeline background agent worker started.")

    def shutdown(self) -> None:
        """Gracefully shutdown background workers."""
        self._stop_event.set()
        try:
            self._queue.put_nowait({"_shutdown": True})
        except queue.Full:
            pass
        if self._worker_thread and self._worker_thread.is_alive():
            self._worker_thread.join(timeout=3.0)
        try:
            logger.info("Unified Detection Pipeline worker stopped.")
        except Exception:
            pass

    def _is_in_cooldown(self, source_ip: str, attack_type: str) -> bool:
        """Check if this source_ip and attack_type was recently enqueued for agent processing."""
        now = time.monotonic()
        key = (source_ip, attack_type)
        with self._cooldown_lock:
            last_time = self._cooldown_cache.get(key, 0.0)
            if now - last_time < COOLDOWN_WINDOW_SECONDS:
                return True
            self._cooldown_cache[key] = now
            # Clean old entries
            if len(self._cooldown_cache) > 1000:
                cutoff = now - (COOLDOWN_WINDOW_SECONDS * 2)
                self._cooldown_cache = {
                    k: v for k, v in self._cooldown_cache.items() if v > cutoff
                }
            return False

    def process_flow(
        self,
        features: dict[str, Any],
        metadata: dict[str, Any] | None = None,
        wait_for_agents: bool = False,
    ) -> dict[str, Any]:
        """
        Process a single network flow through the validated detection pipeline.

        Args:
            features: 39-feature dictionary matching CICIoT2023 schema.
            metadata: Optional dictionary with source, source_ip, destination_ip, protocol, etc.
            wait_for_agents: If True, blocks until SHAP and multi-agent pipeline finish.
                             If False, returns fast detection result immediately and runs agents in background.

        Returns:
            Dictionary containing prediction, confidence, risk assessment, and (if wait_for_agents) agent report.
        """
        metadata = metadata or {}
        source = metadata.get("source", "direct_api")
        source_ip = metadata.get("source_ip", "127.0.0.1")
        destination_ip = metadata.get("destination_ip")
        protocol = metadata.get("protocol")
        packet_rate = float(features.get("Rate", 0.0))

        start_time = time.perf_counter()
        request_id = metadata.get("request_id") or str(uuid4())

        # Step 1 & 2: Fast ML Detection
        # If wait_for_agents=True, calculate SHAP directly during inference
        detector_result = inference.predict(features, run_shap=wait_for_agents, strict=False)
        latency_ms = round((time.perf_counter() - start_time) * 1000, 2)

        pred_label = detector_result.get("prediction", "Benign")
        is_attack = detector_result.get("is_attack", pred_label != "Benign")
        confidence = float(detector_result.get("confidence", 0.0))

        detection_result = {
            **detector_result,
            "is_attack": is_attack,
            "request_id": request_id,
            "timestamp": datetime.now(timezone.utc),
            "source": source,
            "source_ip": source_ip,
            "destination_ip": destination_ip,
            "protocol": protocol,
            "latency_ms": latency_ms,
        }

        with self._stats_lock:
            self._total_processed += 1
            if is_attack:
                self._attacks_detected += 1
            else:
                self._benign_flows += 1

        # Step 3: Fast Path for Benign Flows
        if not is_attack:
            # Record traffic sample for telemetry & analytics
            self._record_traffic_sample(
                source_ip=source_ip,
                packet_rate=packet_rate,
                risk_score=0.0,
                prediction="Benign",
            )
            # Emit real-time telemetry event
            publish_event("traffic_telemetry", {
                "source_ip": source_ip,
                "packet_rate": packet_rate,
                "prediction": "Benign",
                "risk_score": 0.0,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            })
            return detection_result

        # Step 4: Attack Flow Escalation
        if wait_for_agents:
            # Synchronous execution
            incident_report = self._run_full_agent_escalation(
                detection_result=detection_result,
                features=features,
                metadata=metadata,
            )
            return incident_report

        # Asynchronous execution for high-throughput wire monitoring or batch replay
        in_cooldown = self._is_in_cooldown(source_ip, pred_label)
        if in_cooldown:
            # Increment existing incident counter in DB without running full pipeline
            self._update_incident_occurrence(
                source=source,
                source_ip=source_ip,
                attack_type=pred_label,
                confidence=confidence,
            )
            detection_result["status"] = "Correlated (In Cooldown)"
            return detection_result

        # Queue for background multi-agent analysis
        queue_item = {
            "detection_result": detection_result,
            "features": features,
            "metadata": metadata,
            "queued_at": time.time(),
        }
        try:
            self._queue.put_nowait(queue_item)
            detection_result["status"] = "Queued for Multi-Agent Analysis"
        except queue.Full:
            with self._stats_lock:
                self._agent_runs_dropped += 1
            logger.warning("Agent queue full (%d items); dropping deep analysis for %s", self.queue_maxsize, pred_label)
            detection_result["status"] = "Dropped (Queue Full)"

        return detection_result

    def _run_full_agent_escalation(
        self,
        detection_result: dict[str, Any],
        features: dict[str, Any],
        metadata: dict[str, Any],
    ) -> dict[str, Any]:
        """Execute SHAP explainability, Multi-Agent Orchestration, and persist the incident."""
        source = metadata.get("source", "direct_api")
        source_ip = metadata.get("source_ip", detection_result.get("source_ip", "127.0.0.1"))
        destination_ip = metadata.get("destination_ip", detection_result.get("destination_ip"))
        protocol = metadata.get("protocol", detection_result.get("protocol"))

        # If SHAP wasn't already generated, generate it now
        if not detection_result.get("top_features"):
            try:
                shap_result = inference.predict(features, run_shap=True, strict=False)
                detection_result["top_features"] = shap_result.get("top_features", [])
                detection_result["shap_base_value"] = shap_result.get("shap_base_value")
                detection_result["shap_latency_ms"] = shap_result.get("shap_latency_ms", 0.0)
            except Exception as e:
                logger.warning("SHAP calculation during escalation failed: %s", e)

        # Execute the multi-agent pipeline (RAG, Evidence, Risk, Mitigation, Validation, Report)
        incident_report = run_pipeline(detection_result)
        if "agent_execution_traces" in incident_report and "traces" not in incident_report:
            incident_report["traces"] = incident_report["agent_execution_traces"]

        # Record traffic sample for telemetry
        risk_score = float(incident_report.get("risk_assessment", {}).get("risk_score", 0.0))
        packet_rate = float(features.get("Rate", 0.0))
        self._record_traffic_sample(
            source_ip=source_ip,
            packet_rate=packet_rate,
            risk_score=risk_score,
            prediction=detection_result.get("prediction", "Unknown"),
        )

        # Persist incident to DB with SOC-style hygiene
        db = SessionLocal()
        try:
            record = save_incident(
                db=db,
                pipeline_result=incident_report,
                source=source,
                source_ip=source_ip,
                destination_ip=destination_ip,
                protocol=protocol,
                status="Awaiting Review",
            )
            if record is not None:
                incident_report["id"] = record.id
                incident_report["source_ip"] = record.source_ip
                incident_report["status"] = record.status
                incident_report["occurrence_count"] = record.occurrence_count
        except Exception as e:
            logger.error("Failed to persist incident in database: %s", e, exc_info=True)
        finally:
            db.close()

        with self._stats_lock:
            self._agent_runs_completed += 1

        return incident_report

    def _worker_loop(self) -> None:
        """Background worker thread processing attack flows asynchronously."""
        while not self._stop_event.is_set():
            try:
                item = self._queue.get(timeout=1.0)
            except queue.Empty:
                continue

            if item.get("_shutdown"):
                break

            try:
                detection_result = item["detection_result"]
                features = item["features"]
                metadata = item["metadata"]

                logger.info(
                    "Background worker starting multi-agent analysis for %s from %s",
                    detection_result.get("prediction"),
                    metadata.get("source_ip"),
                )
                self._run_full_agent_escalation(
                    detection_result=detection_result,
                    features=features,
                    metadata=metadata,
                )
            except Exception as exc:
                logger.error("Error in detection pipeline background worker: %s", exc, exc_info=True)
            finally:
                self._queue.task_done()

    def _record_traffic_sample(
        self,
        source_ip: str,
        packet_rate: float,
        risk_score: float,
        prediction: str,
    ) -> None:
        """Persist a lightweight traffic telemetry sample in SQLite."""
        db = SessionLocal()
        try:
            db.add(
                TrafficSample(
                    source_ip=source_ip,
                    packet_rate=packet_rate,
                    risk_score=risk_score,
                    prediction=prediction,
                    timestamp=datetime.now(timezone.utc).replace(tzinfo=None),
                )
            )
            db.commit()
        except Exception as e:
            logger.debug("Failed to record traffic sample: %s", e)
        finally:
            db.close()

    def _update_incident_occurrence(
        self,
        source: str,
        source_ip: str,
        attack_type: str,
        confidence: float,
    ) -> None:
        """Increment occurrence counter for active cooldown incident."""
        db = SessionLocal()
        try:
            existing = (
                db.query(IncidentRecord)
                .filter(
                    IncidentRecord.source == source,
                    IncidentRecord.source_ip == source_ip,
                    IncidentRecord.attack_type == attack_type,
                )
                .order_by(IncidentRecord.timestamp.desc())
                .first()
            )
            if existing:
                existing.occurrence_count = (existing.occurrence_count or 1) + 1
                existing.last_seen_at = datetime.now(timezone.utc).replace(tzinfo=None)
                existing.confidence = max(existing.confidence, confidence)
                db.commit()
                publish_event("incident_updated", {
                    "id": existing.id,
                    "request_id": existing.request_id,
                    "attack_type": existing.attack_type,
                    "source_ip": existing.source_ip,
                    "occurrence_count": existing.occurrence_count,
                    "confidence": existing.confidence,
                    "status": existing.status,
                })
        except Exception as e:
            logger.debug("Failed to update incident occurrence: %s", e)
        finally:
            db.close()

    def get_stats(self) -> dict[str, Any]:
        """Return diagnostic statistics about the detection pipeline."""
        with self._stats_lock:
            return {
                "queue_size": self._queue.qsize(),
                "queue_maxsize": self.queue_maxsize,
                "total_processed": self._total_processed,
                "attacks_detected": self._attacks_detected,
                "benign_flows": self._benign_flows,
                "agent_runs_completed": self._agent_runs_completed,
                "agent_runs_dropped": self._agent_runs_dropped,
                "worker_alive": self._worker_thread.is_alive() if self._worker_thread else False,
            }


# Register graceful shutdown on process exit
_pipeline_instance: DetectionPipelineService | None = None


def get_detection_pipeline() -> DetectionPipelineService:
    global _pipeline_instance
    if _pipeline_instance is None:
        _pipeline_instance = DetectionPipelineService.get_instance()
    return _pipeline_instance


@atexit.register
def _cleanup_pipeline() -> None:
    try:
        logging.disable(logging.CRITICAL)
        if _pipeline_instance is not None:
            _pipeline_instance.shutdown()
    except Exception:
        pass
