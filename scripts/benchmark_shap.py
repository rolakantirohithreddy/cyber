import sys
import time
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.ml_model import inference

def main():
    print("=" * 60)
    print("SHAP TreeExplainer Cold vs Warm Benchmarking")
    print("=" * 60)

    mgr = inference.get_model_manager()
    sample = {col: float(mgr.training_means[i]) for i, col in enumerate(mgr.feature_columns)}
    sample["Rate"] = 45000.0
    sample["UDP"] = 1.0
    sample["Tot size"] = 1420.0

    # Cold run
    t0 = time.perf_counter()
    pred1 = mgr.predict(sample, explain=True)
    cold_ms = (time.perf_counter() - t0) * 1000

    # Warm run 1
    t1 = time.perf_counter()
    pred2 = mgr.predict(sample, explain=True)
    warm1_ms = (time.perf_counter() - t1) * 1000

    # Warm run 2
    t2 = time.perf_counter()
    pred3 = mgr.predict(sample, explain=True)
    warm2_ms = (time.perf_counter() - t2) * 1000

    print(f"Cold Start (Explainer Initialization + Inference): {cold_ms:.2f} ms")
    print(f"Warm Run 1 (Cached Explainer Inference): {warm1_ms:.2f} ms")
    print(f"Warm Run 2 (Cached Explainer Inference): {warm2_ms:.2f} ms")
    print(f"Prediction: {pred3['prediction']} (Confidence: {pred3['confidence']:.2%})")
    print(f"Top features count: {len(pred3.get('top_features', []))}")
    for f in pred3.get("top_features", [])[:3]:
        print(f"  * {f['feature']}: SHAP {f['shap_value']:+.4f} ({f['direction']})")

if __name__ == "__main__":
    main()
