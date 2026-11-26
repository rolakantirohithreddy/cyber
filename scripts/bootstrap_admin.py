#!/usr/bin/env python3
"""Wrapper invoking app.bootstrap for local and container admin provisioning."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.bootstrap import main  # noqa: E402


if __name__ == "__main__":
    raise SystemExit(main())
