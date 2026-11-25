"""Detection package initialization."""

from app.services.detection.pipeline_service import (
    DetectionPipelineService,
    get_detection_pipeline,
)

__all__ = ["DetectionPipelineService", "get_detection_pipeline"]
