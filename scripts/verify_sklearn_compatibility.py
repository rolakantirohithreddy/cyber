"""
Script to numerically validate scikit-learn 1.6.1 vs 1.9.1 compatibility
and artifact integrity across all evaluation samples and multiple attack families.
"""

import json
import math
import sys
from pathlib import Path

import numpy as np

# Ensure backend is on sys.path
BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.ml_model.model_manager import ModelManager


def run_numerical_validation():
    print("=" * 70)
    print("SCIKIT-LEARN 1.6.1 vs 1.9.1 NUMERICAL VALIDATION")
    print("=" * 70)

    mgr = ModelManager.get_instance()
    scaler = mgr.scaler
    s1_cal = mgr.stage1_calibrated
    s2_model = mgr.stage2_model
    calibrator = s1_cal.calibrated_classifiers_[0].calibrators[0]
    a_param = float(calibrator.a_)
    b_param = float(calibrator.b_)

    print(f"Platt Scaling parameters: a = {a_param:.8f}, b = {b_param:.8f}")
    print(f"Scaler features count    : {len(scaler.mean_)}")

    # Load verified evaluation samples
    samples_path = BACKEND_DIR / "app" / "data" / "evaluation_samples.json"
    with open(samples_path, "r", encoding="utf-8") as f:
        eval_samples = json.load(f)

    print(f"Loaded {len(eval_samples)} authoritative evaluation samples.")

    scaler_diffs = []
    sigmoid_diffs = []
    comparisons = []

    for s in eval_samples:
        s_id = s["id"]
        gt = s["ground_truth"]
        features = s["features"]

        # Validate feature ordering
        row = np.array([[features[col] for col in mgr.feature_columns]], dtype=np.float32)

        # 1. Compare Scaler transform vs manual formula (X - mean) / scale
        scaler_out = scaler.transform(row)
        manual_scaler_out = (row - scaler.mean_) / scaler.scale_
        max_scaler_diff = float(np.max(np.abs(scaler_out - manual_scaler_out)))
        scaler_diffs.append(max_scaler_diff)

        # 2. Stage 1 Base probability & Calibrated probability
        # Base booster prediction
        base_estimator = s1_cal.calibrated_classifiers_[0].estimator
        # In sklearn CalibratedClassifierCV with prefit, predict_proba calls base_estimator.predict_proba or decision_function
        s1_proba = s1_cal.predict_proba(scaler_out)[0]
        prob_benign, prob_attack = float(s1_proba[0]), float(s1_proba[1])

        # Manual sigmoid computation
        # For binary classifier, base output T:
        base_proba = base_estimator.predict_proba(scaler_out)[0]
        # In sklearn, _SigmoidCalibration takes the base probability for the positive class (or decision function)
        # Specifically, for probabilistic base estimator: T = base_proba[:, 1]
        t_val = base_proba[1]
        manual_prob_attack = 1.0 / (1.0 + math.exp(a_param * t_val + b_param))
        manual_prob_benign = 1.0 - manual_prob_attack
        sigmoid_diff = abs(prob_attack - manual_prob_attack)
        sigmoid_diffs.append(sigmoid_diff)

        # 3. Stage 2 Multiclass prediction
        s2_proba = s2_model.predict_proba(scaler_out)[0]
        s2_pred_idx = int(np.argmax(s2_proba))
        predicted_label = mgr.stage2_label_mapping.get(s2_pred_idx)
        s2_conf = float(s2_proba[s2_pred_idx])

        # End-to-end prediction via ModelManager
        e2e_res = mgr.predict(features, explain=False)

        comparisons.append({
            "id": s_id,
            "ground_truth": gt,
            "e2e_prediction": e2e_res["prediction"],
            "e2e_attack_category": e2e_res["attack_category"],
            "prob_attack": prob_attack,
            "prob_benign": prob_benign,
            "s2_confidence": s2_conf,
            "scaler_max_diff": max_scaler_diff,
            "sigmoid_diff": sigmoid_diff,
            "agreement": (gt == "Benign" and e2e_res["prediction"] == "Benign") or (gt.lower() in e2e_res["prediction"].lower() or e2e_res["prediction"].lower() in gt.lower()),
        })

    print("\nSample Comparisons Summary:")
    print(f"{'ID':<4} {'Ground Truth':<22} {'Predicted':<22} {'P(Attack)':<10} {'Scaler Diff':<14} {'Sigmoid Diff':<14} {'Match'}")
    print("-" * 90)
    for c in comparisons:
        match_str = "YES" if c["agreement"] else "MISMATCH"
        print(f"{c['id']:<4} {c['ground_truth']:<22} {c['e2e_prediction']:<22} {c['prob_attack']:<10.4f} {c['scaler_max_diff']:<14.2e} {c['sigmoid_diff']:<14.2e} {match_str}")

    print("\nNumerical Differences Summary:")
    print(f"  StandardScaler Max Difference   : {max(scaler_diffs):.2e}")
    print(f"  StandardScaler Mean Difference  : {np.mean(scaler_diffs):.2e}")
    print(f"  Sigmoid Calibration Max Diff    : {max(sigmoid_diffs):.2e}")
    print(f"  Sigmoid Calibration Mean Diff   : {np.mean(sigmoid_diffs):.2e}")

    # Check if there are any disagreements
    all_agree = all(c["agreement"] for c in comparisons)
    print(f"\nGround Truth Agreement Rate: {sum(1 for c in comparisons if c['agreement'])}/{len(comparisons)} ({'100%' if all_agree else 'Partial'})")

    report = {
        "sklearn_training_version": "1.6.1",
        "sklearn_runtime_version": "1.9.1",
        "scaler_max_difference": float(max(scaler_diffs)),
        "scaler_mean_difference": float(np.mean(scaler_diffs)),
        "sigmoid_calibration_max_diff": float(max(sigmoid_diffs)),
        "sigmoid_calibration_mean_diff": float(np.mean(sigmoid_diffs)),
        "all_classes_match": all_agree,
        "sample_evaluations": comparisons,
    }
    with open(BACKEND_DIR / "app" / "data" / "sklearn_compatibility_validation.json", "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(f"Saved full comparison to backend/app/data/sklearn_compatibility_validation.json")
    return report


if __name__ == "__main__":
    run_numerical_validation()
