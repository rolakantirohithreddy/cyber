"""Install or check the published KRONOS Stage 2 model using only Python's stdlib."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import tempfile
from urllib.request import urlopen

NAME = "stage2_multiclass_20260927_184325.json"
SHA256 = "ecacc23e761614c862c53a9b642539f40ac06820dbeec03ed92990a81b52c643"
URL = f"https://github.com/rolakantirohithreddy/cyber/releases/download/v3.0.0/{NAME}"
DEFAULT = Path(__file__).resolve().parents[1] / "backend/app/services/ml_model"


def verify(path):
    with path.open("rb") as file:
        if hashlib.file_digest(file, "sha256").hexdigest() != SHA256:
            raise ValueError(f"SHA-256 mismatch for {path}. No files replaced.")


def install(directory, source=None, check=False):
    target = directory / NAME
    if check or target.exists():
        verify(target)
        return target
    directory.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=directory) as tmp:
        staged = Path(tmp) / NAME
        with (source.open("rb") if source else urlopen(URL, timeout=90)) as stream:
            with staged.open("wb") as file:
                shutil.copyfileobj(stream, file)
        verify(staged)
        os.replace(staged, target)
    return target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, default=DEFAULT)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--source", type=Path, help="Local copy of the release JSON")
    group.add_argument("--check", action="store_true", help="Check only, never download")
    args = parser.parse_args()
    try:
        print("Verified", install(args.directory, args.source, args.check))
    except (OSError, ValueError) as error:
        parser.exit(1, f"Model setup failed: {error}\nRelease: {URL}\n")
