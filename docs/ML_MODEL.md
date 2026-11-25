# Machine Learning Model Architecture & Inference Specification

## 1. Overview

KRONOS employs a production-grade, two-stage hierarchical machine learning pipeline trained on the **CICIoT2023** cybersecurity dataset:

- **Stage 1**: Binary Classifier (`stage1_binary_*.json` / `stage1_calibrated_*.joblib`)
  - Evaluates whether network flow traffic is `Benign` vs `Attack`.
  - Calibrated using Platt Sigmoid scaling (`CalibratedClassifierCV`) to output well-calibrated probabilities.
- **Stage 2**: Multiclass Classifier (`stage2_multiclass_*.json` / `stage2_label_mapping.json`)
  - If Stage 1 detects an attack, Stage 2 identifies the specific attack category across **33 granular attack classes**.
- **Explainability**: SHAP (SHapley Additive exPlanations)
  - Evaluates exact feature importance contributions using a cached `TreeExplainer` instance.

---

## 2. Artifact Registry & Deserialization Safety

All model artifacts are stored under `backend/app/services/ml_model/`:

| Artifact | Format | Description |
|---|---|---|
| `feature_columns.json` | JSON | Authoritative ordered list of 39 input features |
| `scaler.joblib` | Scikit-learn Joblib | Fitted `StandardScaler` containing training means and scales |
| `label_mapping.json` | JSON | Stage 1 binary class mapping (`0: Benign, 1: Attack`) |
| `stage1_binary_20260927_184325.json` | Native XGBoost JSON | Native C++ XGBoost booster format (safe deserialization) |
| `stage1_calibrated_20260927_184325.joblib` | Scikit-learn Joblib | Calibrated classifier with Platt sigmoid scaling |
| `stage2_label_mapping.json` | JSON | Stage 2 contiguous mapping covering 33 attack classes |
| `stage2_multiclass_20260927_184325.json` | Native XGBoost JSON | 120 MB multiclass XGBoost booster (33 classes) |

### Deserialization Security:
Joblib unpickling can pose code execution risks if unvetted models are loaded. KRONOS:
1. Loads models exclusively from trusted, local application paths.
2. Eliminates global monkey-patching of `xgboost.core.Booster.__setstate__`.
3. Employs a scoped, thread-safe deserialization context in `ModelManager._load_calibrated_stage1()` that restores default booster state immediately upon loading.

---

## 3. Strict 39-Feature Schema Validation

`feature_columns.json` is treated as the strict, authoritative schema.
Before any inference takes place:
1. Every required feature must be present in the input.
2. Missing features strictly raise `FeatureValidationError` (HTTP 422). Missing values are **never** silently filled with zeros.
3. Values must be finite numbers (`math.isfinite()`). `NaN` and `Infinity` are rejected.
4. Feature values are ordered in the exact sequence expected by `StandardScaler`.

---

## 4. Stage 2 Attack Taxonomy (33 Classes)

Stage 2 classifies malicious traffic into 33 granular attack categories belonging to 7 major attack vectors:

1. **DDoS Attacks**:
   - `DDoS-ICMP_Flood`
   - `DDoS-UDP_Flood`
   - `DDoS-TCP_Flood`
   - `DDoS-SYN_Flood`
   - `DDoS-PSHACK_Flood`
   - `DDoS-RSTFINFlood`
   - `DDoS-SynonymousIP_Flood`
   - `DDoS-ICMP_Fragmentation`
   - `DDoS-UDP_Fragmentation`
   - `DDoS-ACK_Fragmentation`
   - `DDoS-HTTP_Flood`
   - `DDoS-SlowLoris`

2. **DoS Attacks**:
   - `DoS-UDP_Flood`
   - `DoS-TCP_Flood`
   - `DoS-SYN_Flood`
   - `DoS-HTTP_Flood`

3. **Mirai Botnet**:
   - `Mirai-greeth_flood`
   - `Mirai-greip_flood`
   - `Mirai-udpplain`

4. **Reconnaissance & Scanning**:
   - `Recon-HostDiscovery`
   - `Recon-OSScan`
   - `Recon-PortScan`
   - `Recon-PingSweep`
   - `Vulnerability-Scan`

5. **Spoofing**:
   - `DNS_SPOOFING`
   - `MITM-ArpSpoofing`

6. **Web-Based Exploits**:
   - `SqlInjection`
   - `CommandInjection`
   - `XSS`
   - `Backdoor_Malware`
   - `Uploading_Attack`
   - `BrowserHijacking`

7. **Brute Force**:
   - `DictionaryBruteForce`

---

## 5. Distribution-Shift & Uncertainty Assessment

KRONOS extracts genuine training statistics from `scaler.joblib`:
- `training_means`: `scaler.mean_` across all 39 features.
- `training_stds`: `scaler.scale_` across all 39 features.

For every inference request:
1. Input z-scores are calculated: $z_i = \frac{x_i - \mu_i}{\sigma_i}$.
2. Features with $|z_i| > 3.0$ are flagged as anomalous.
3. If more than 8 features exhibit $|z_i| > 3.0$, a `distribution_shift_warning` is raised.
4. Borderline predictions (confidence $< 60\%$) are flagged with `status: "uncertain"`.
