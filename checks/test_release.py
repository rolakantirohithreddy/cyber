"""Offline checks. Run from the repository root via unittest discovery."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from scripts import model


class ReleaseChecks(unittest.TestCase):
    def test_installer_checks_before_publishing(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            source = folder / "sample"
            source.write_bytes(b"example")
            with self.assertRaises(ValueError):
                model.install(folder, source)
            self.assertFalse((folder / model.NAME).exists())
            with patch.object(model, "SHA256", hashlib.sha256(b"example").hexdigest()):
                target = model.install(folder, source)
                self.assertEqual(model.install(folder, check=True), target)
                target.write_bytes(b"changed")
                with self.assertRaises(ValueError):
                    model.install(folder, source)
                self.assertEqual(target.read_bytes(), b"changed")

    @unittest.skipUnless(os.name == "posix", "Bash deployment targets Linux")
    def test_health_gate(self):
        with tempfile.TemporaryDirectory() as tmp:
            for command, body in {
                "docker": "echo healthy",
                "sleep": "exit 0",
                "curl": """case "$*" in
                    */api/health/ready) echo "$RESPONSE";;
                    */healthz) exit 0;;
                    *) exit 1;;
                esac""",
            }.items():
                path = Path(tmp) / command
                path.write_text("#!/bin/sh\n" + body + "\n")
                path.chmod(0o700)
            for status, model_ok, db_ok, success in [
                ("ready", True, True, True),
                ("degraded", False, True, False),
                ("ready", True, False, False),
                ("ok", False, False, False),
            ]:
                payload = json.dumps({"status": status, "ml_engine": {"ready": model_ok},
                                      "database": {"connected": db_ok}})
                result = subprocess.run(["bash", "deploy/healthcheck.sh", "1"],
                                        env={**os.environ, "PATH": tmp + ":" + os.environ["PATH"],
                                             "RESPONSE": payload}, capture_output=True, timeout=10)
                self.assertEqual(result.returncode == 0, success, result.stderr)
