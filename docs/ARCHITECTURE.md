# KRONOS System Architecture

## 1. Executive Summary

**KRONOS** (Multi-Agent Explainable Cybersecurity Incident Response Assistant for IoT Networks) is an intelligent Security Operations Center (SOC) backend engineered to detect, explain, and mitigate cyberattacks targeting IoT infrastructure in real time.

KRONOS operates as a miniature intelligent Security Operations Center rather than a static ML dashboard. It bridges the gap between raw packet capture, machine learning inference, explainable AI (SHAP), threat intelligence (MITRE ATT&CK / NIST), and human-approved containment.

```mermaid
flowchart TD
    A["Network Traffic / Data Input"] --> B["Traffic Ingestion Engine"]
    B --> C["Strict 39-Feature Schema Validation"]
    C --> D["Stage 1: Calibrated XGBoost Binary Classifier"]
    D --> E{"Attack Detected?"}
    
    E -- No (Benign) --> F["Telemetry Logger (TrafficSample)"]
    F --> G["Real-Time SSE Event Bus"]
    
    E -- Yes (Attack) --> H["Stage 2: Multiclass XGBoost Classifier (33 Classes)"]
    H --> I["Distribution Shift & Uncertainty Assessment"]
    I --> J["SHAP TreeExplainer (Feature Contributions)"]
    J --> K["Multi-Agent Orchestrator Pipeline"]
    
    subgraph MultiAgent ["Multi-Agent Orchestration Engine"]
        L["RAG / Threat Intel Agent"]
        M["Evidence Agent"]
        N["Risk Scoring Agent (0-100)"]
        O["Mitigation Agent"]
        P["Validation Gatekeeper Agent"]
        Q["Report Synthesis Agent"]
        
        L --> N
        M --> N
        N --> O
        O --> P
        P --> Q
    end
    
    K --> MultiAgent
    Q --> R["Incident Persistence (SQLite & Traces)"]
    R --> S["Real-Time SSE Broadcast (/events/stream)"]
    S --> T["Human Analyst Review & Response Approval"]
    T --> U["Guarded Host Mitigation / Rollback Engine"]
```

---

## 2. Core Subsystems and Separation of Concerns

### 2.1 Centralized Model Manager (`app/services/ml_model/model_manager.py`)
- **Singleton Lifecycle**: Models are loaded strictly once using thread-safe `threading.RLock()`.
- **Safe Deserialization**: Replaces fragile global monkey-patching with a scoped unpickling context for `stage1_calibrated_20260927_184325.joblib`.
- **Strict 39-Feature Input Validation**: Rejects missing features, unexpected keys, `NaN`, and `Infinity` with HTTP 422 `FeatureValidationError`.
- **Explainability**: Caches SHAP `TreeExplainer` on the multiclass Stage 2 model to prevent repeated initialization overhead (~25s savings per call).
- **Distribution-Shift Scoring**: Compares input features against genuine training statistics (`scaler.mean_` and `scaler.scale_`).

### 2.2 Network Traffic Monitoring & Flow Extractor (`app/services/flow_extractor.py`)
- Passive traffic monitoring using Scapy on authorized network interfaces.
- True packet-level flow calculation aligned with the **CICIoT2023** dataset schema:
  - `Tot size`: Average packet size across the flow window (matching scaler baseline).
  - `Header_Length`: Average IP + Transport layer header length per packet.
  - `Rate`: True packet transmission rate (packets/sec).
  - `IAT`: Mean inter-arrival time between packets.
  - Protocol flags and direction tracking.

### 2.3 Unified Detection Pipeline (`app/services/detection/pipeline_service.py`)
- Single authoritative entry point for all traffic sources:
  1. Live Wire Capture (`monitoring.py`)
  2. Direct REST Prediction APIs (`predict.py`, `incident.py`)
  3. Virtual IoT Laboratory (`simulation/virtual_devices.py`)
  4. Labeled Dataset Replay (`simulation/dataset_replay.py`)
  5. Offline PCAP Analysis (`simulation/pcap_analyzer.py`)
- **Fast Path vs Escalation Path**:
  - Benign traffic incurs zero agent or LLM overhead.
  - High-throughput live monitoring uses an asynchronous bounded queue (`Queue(maxsize=500)`) with worker threads to prevent packet drop during heavy SHAP calculation.
  - In-memory cooldown cache (`(source_ip, attack_type) -> timestamp`) prevents alert fatigue and duplicate agent invocations.

### 2.4 Multi-Agent Threat Intelligence Engine (`app/agents/`)
- **RAG Agent**: Versioned retrieval from local knowledge base covering all 33 granular attack classes, MITRE ATT&CK techniques, NIST guidelines, and CISA advisories.
- **Evidence Agent**: Interprets SHAP values against training baselines, correcting misleading interpretations.
- **Risk Assessment Agent**: Centralized deterministic 0–100 scoring with escalation rules for high packet rate abnormalities and repeat attack occurrences.
- **Mitigation Agent**: Policy-driven containment planning generating human-reviewable response steps with rollback metadata.
- **Validation Agent**: Safety gatekeeper rejecting dangerous commands against loopback, gateways, and reserved IP subnets.
- **Report Agent**: Synthesizes executive summaries, attack descriptions, limitations, and analyst action items.
- **Orchestrator**: Executes RAG and Evidence agents concurrently via `ThreadPoolExecutor`, monitors per-agent latencies, and logs execution traces.

### 2.5 Real-Time Event Bus (`app/services/events.py`)
- Server-Sent Events (SSE) publisher (`/events/stream`).
- Thread-safe pub/sub dispatch across worker threads.
- Bounded ring buffer (last 200 events) supporting client reconnection recovery using `Last-Event-ID`.

### 2.6 Guarded Host Mitigation Engine (`app/services/mitigation/host_firewall.py`)
- Safe execution of host firewall rules (`netsh advfirewall` on Windows, `iptables` on Linux).
- Active host modification disabled by default (`ENABLE_HOST_MITIGATION=false`), operating in clearly audited Simulation mode.
- Complete rollback support via `POST /incidents/{id}/rollback`.

### 2.7 Virtual IoT Laboratory & Simulation Engine (`app/simulation/`)
- Fully offline simulation without requiring physical hardware:
  - Virtual Security Camera (`/shot.jpg`, MJPEG, RTSP mock)
  - Virtual Climate Sensor (periodic temperature/humidity JSON telemetry)
  - Virtual Smart Plug (ON/OFF power state relay)
- Labeled evaluation dataset replay with real-time confusion matrix, accuracy, and precision metrics.
- Offline `.pcap` and `.pcapng` upload and analysis engine.
