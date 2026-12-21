from unittest.mock import patch

import pytest

from app.services.ml_model.model_manager import ModelManager


def test_failed_initialization_can_be_retried():
    with patch.object(ModelManager, "_instance", None), patch.object(
        ModelManager, "load_artifacts", side_effect=[FileNotFoundError, None]
    ) as load:
        with pytest.raises(FileNotFoundError):
            ModelManager.get_instance()
        assert ModelManager._instance is None
        assert ModelManager.get_instance() is ModelManager.get_instance()
        assert load.call_count == 2
