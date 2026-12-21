from pathlib import Path

# Repo root: pipeline/src/ripple_pipeline/paths.py -> up four levels.
REPO_ROOT = Path(__file__).resolve().parents[3]
DATA_DIR = REPO_ROOT / "data"
RAW_DIR = DATA_DIR / "raw"
PROCESSED_DIR = DATA_DIR / "processed"
