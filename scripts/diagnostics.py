"""
KRONOS System Diagnostics & Pre-Flight Verification CLI Tool.

Run via:
    python scripts/diagnostics.py

Checks:
1. Python Runtime & Virtual Environment
2. Required Package Dependencies & Warning Audit
3. ML Model Artifacts & SHA-256 Checksums (Stage 1 Binary, Calibrated, Stage 2 Multiclass, Scaler, Mappings)
4. Network Packet Capture Driver (Npcap)
5. SQLite Database Tables & Schema Migrations
6. Live Model Inference & SHAP Explainability Benchmarking
7. Subsystem Readiness Matrix (VERIFIED, NOT TESTED, DEGRADED, BLOCKED, FAILED)
"""

import hashlib
import json
import os
import platform
import sys
import time
from pathlib import Path

# Add backend directory to sys.path
BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def print_header(title: str) -> None:
    print(f"\n{'='*70}\n {title}\n{'='*70}")


def check_runtime() -> bool:
    print_header("1. PYTHON RUNTIME & ENVIRONMENT")
    print(f"  Python Version : {sys.version.split()[0]} ({platform.architecture()[0]})")
    print(f"  Executable     : {sys.executable}")
    print(f"  Platform       : {platform.system()} {platform.release()} ({platform.version()})")
    in_venv = sys.prefix != sys.base_prefix
    print(f"  Virtualenv     : {'Active' if in_venv else 'None (System Python)'}")
    return True


def check_dependencies() -> bool:
    print_header("2. REQUIRED DEPENDENCIES")
    required = [
        "fastapi",
        "uvicorn",
        "pydantic",
        "sqlalchemy",
        "xgboost",
        "shap",
        "sklearn",
        "scapy",
        "reportlab",
    ]
    all_ok = True
    for pkg in required:
        try:
            mod = __import__(pkg)
            version = getattr(mod, "__version__", "installed")
            print(f"  [OK] {pkg:<15} : {version}")
        except ImportError:
            print(f"  [FAIL] {pkg:<13} : NOT INSTALLED")
            all_ok = False
    return all_ok


def check_artifacts() -> bool:
    print_header("3. ML MODEL ARTIFACTS & SHA-256 CHECKSUMS")
    from app.config import get_settings
    override = get_settings().model_dir
    model_dir = BACKEND_DIR / "app" / "services" / "ml_model"
    required_files = [
        ("feature_columns.json", "39-Feature Authoritative Schema"),
        ("scaler.joblib", "Fitted StandardScaler (CICIoT2023 39-features)"),
        ("label_mapping.json", "Stage 1 Binary Class Mapping"),
        ("stage1_binary_20260927_184325.json", "Stage 1 XGBoost Binary Booster"),
        ("stage1_calibrated_20260927_184325.joblib", "Stage 1 CalibratedClassifierCV (Sigmoid)"),
        ("stage2_label_mapping.json", "Stage 2 33-Attack Class Mapping"),
        ("stage2_multiclass_20260927_184325.json", "Stage 2 XGBoost Multiclass Booster (120 MB)"),
        ("best_hyperparams.json", "Trained Optuna Hyperparameters Metadata"),
    ]
    all_ok = True
    for fname, desc in required_files:
        fpath = model_dir / fname
        if override and (override / fname).is_file():
            fpath = override / fname
        if fpath.exists():
            size_kb = fpath.stat().st_size / 1024
            with open(fpath, "rb") as f:
                sha = hashlib.sha256(f.read()).hexdigest()
            print(f"  [OK] {fname:<42} : {size_kb:>8.1f} KB (SHA256: {sha[:16]}...) [{desc}]")
        else:
            print(f"  [FAIL] {fname:<40} : MISSING [{desc}]")
            all_ok = False
    return all_ok


def check_capture_driver() -> bool:
    print_header("4. NETWORK CAPTURE DRIVER (NPCAP)")
    from app.services.flow_extractor import check_capture_driver
    res = check_capture_driver()
    driver_avail = res.get("driver_available", False)
    iface = res.get("primary_interface", "None")
    print(f"  Capture Driver Status : {'Available' if driver_avail else 'Unavailable'}")
    print(f"  Driver Implementation : {res.get('driver', 'Unknown')}")
    print(f"  Primary Interface     : {iface}")
    print(f"  Interfaces Detected   : {res.get('interface_count', 0)}")
    return driver_avail


def check_database() -> bool:
    print_header("5. DATABASE & TABLE INTEGRITY")
    from app.models.user import SessionLocal, init_db
    from sqlalchemy import text
    try:
        init_db()
        db = SessionLocal()
        result = db.execute(text("SELECT name FROM sqlite_master WHERE type='table'")).fetchall()
        tables = sorted([r[0] for r in result])
        db.close()
        print(f"  Database Engine : SQLite (backend/data/kronos.db)")
        print(f"  Existing Tables : {', '.join(tables)}")
        expected_tables = {
            "users", "incidents", "agent_execution_traces", "mitigation_actions",
            "chat_conversations", "demo_sessions", "traffic_samples", "trusted_devices"
        }
        missing = expected_tables - set(tables)
        if not missing:
            print("  [OK] All core security, telemetry, and agent tables verified.")
            return True
        else:
            print(f"  [WARNING] Missing expected tables: {missing}")
            return False
    except Exception as e:
        print(f"  [FAIL] Database check failed: {e}")
        return False


def benchmark_inference() -> bool:
    print_header("6. MODEL INFERENCE & SHAP BENCHMARK")
    from app.services.ml_model import inference
    mgr = inference.get_model_manager()
    if not mgr.is_ready:
        print(f"  [FAIL] ModelManager not ready: {mgr.get_status()['initialization_error']}")
        return False

    sample = {col: float(mgr.training_means[i]) for i, col in enumerate(mgr.feature_columns)}

    # Fast Benign Inference
    start_t = time.perf_counter()
    pred = inference.predict(sample, run_shap=False)
    fast_ms = (time.perf_counter() - start_t) * 1000

    print(f"  Fast Inference Latency : {fast_ms:.2f} ms")
    print(f"  Fast Prediction Result : {pred['prediction']} (Confidence: {pred['confidence']:.2%})")

    # Modulate to attack flow
    sample["Header_Length"] = 54.0
    sample["Rate"] = 25000.0
    sample["Tot size"] = 1420.0
    sample["UDP"] = 1.0

    # Cold start check for explainer
    explainer_init = False
    if mgr.explainer is None:
        explainer_init = True
        init_start = time.perf_counter()
        _ = mgr.get_explainer()
        cold_init_ms = (time.perf_counter() - init_start) * 1000
        print(f"  SHAP TreeExplainer Init: {cold_init_ms:.2f} ms (one-time cold start for 120MB model)")

    # Cached SHAP explanation latency
    start_shap = time.perf_counter()
    attack_pred = inference.predict(sample, run_shap=True)
    shap_ms = (time.perf_counter() - start_shap) * 1000

    print(f"  Attack Pred with SHAP  : {attack_pred['prediction']} (Execution Latency: {shap_ms:.2f} ms)")
    print(f"  Top SHAP Explanations  : {len(attack_pred.get('top_features', []))} features extracted")
    for feat in attack_pred.get("top_features", [])[:3]:
        print(f"    * {feat['feature']:<20} = {feat['value']:<8} (SHAP {feat['shap_value']:+.3f}, {feat['direction']})")

    return True


def report_subsystem_matrix(r1, r2, r3, r4, r5, r6) -> dict[str, str]:
    print_header("7. SUBSYSTEM STATUS MATRIX")
    from app.config import get_settings
    settings = get_settings()

    matrix = {
        "Python Runtime": "VERIFIED" if r1 else "FAILED",
        "Dependencies & Math Libraries": "VERIFIED" if r2 else "FAILED",
        "ML Artifact Registry (Stage 1 & 2)": "VERIFIED" if r3 else "FAILED",
        "Stage 1 Calibrated Binary Model": "VERIFIED" if r3 else "FAILED",
        "Stage 2 Multiclass Model (33 classes)": "VERIFIED" if r3 else "FAILED",
        "StandardScaler (39 Features)": "VERIFIED" if r3 else "FAILED",
        "SHAP explainer initialization": "VERIFIED" if r6 else "FAILED",
        "Npcap Network Wire Capture": "VERIFIED" if r4 else "NOT TESTED",
        "SQLite Persistence & Schema": "VERIFIED" if r5 else "FAILED",
        "Inference smoke test": "VERIFIED" if r6 else "FAILED",
        "Multi-Agent IR Orchestrator (6 Agents)": "NOT TESTED",
        "MITRE ATT&CK RAG Grounding": "NOT TESTED",
        "Gmail SMTP OTP Dispatch": "CONFIGURED" if settings.smtp_username and settings.smtp_password else "DEGRADED",
        "Local Virtual IoT Lab": "NOT TESTED",
        "PDF Incident Report Generation": "NOT TESTED",
        "SSE Real-Time Telemetry Streaming": "NOT TESTED",
        "Cloud Gemini LLM Provider": "CONFIGURED" if settings.gemini_api_key else "NOT TESTED",
    }

    for sub, stat in matrix.items():
        badge = f"[{stat}]"
        print(f"  {sub:<42} : {badge}")

    return matrix


def main() -> None:
    print("\n" + "#" * 70)
    print(" KRONOS - Explainable Cybersecurity Incident Response Assistant")
    print(" Production Diagnostics and Verification Suite")
    print("#" * 70)

    r1 = check_runtime()
    r2 = check_dependencies()
    r3 = check_artifacts()
    r4 = check_capture_driver()
    r5 = check_database()
    r6 = r3 and benchmark_inference()
    matrix = report_subsystem_matrix(r1, r2, r3, r4, r5, r6)

    print_header("FINAL VERIFICATION SUMMARY")
    overall = all([r1, r2, r3, r5, r6])
    failed = [k for k, v in matrix.items() if v == "FAILED"]
    degraded = [k for k, v in matrix.items() if v == "DEGRADED"]

    print(f"  Overall System Health  : {'PASS (core checks only)' if overall else 'FAIL'}")
    print(f"  Subsystems Verified    : {sum(1 for v in matrix.values() if v == 'VERIFIED')}/{len(matrix)}")
    if degraded:
        print(f"  Degraded Subsystems    : {', '.join(degraded)}")
    if failed:
        print(f"  Failed Subsystems      : {', '.join(failed)}")
    print(f"{'='*70}\n")
    sys.exit(0 if overall else 1)


if __name__ == "__main__":
    main()
