# Multi-Agent Workflow, Dependencies & Orchestration

KRONOS implements a deterministic, multi-agent incident response pipeline. Each agent possesses explicit typed inputs, outputs, error handling, and performance logging.

---

## 1. Agent Pipeline Dependency Graph

```mermaid
flowchart TD
    A["Raw Detection Result (Inference Output)"] --> B["Multi-Agent Orchestrator (run_pipeline)"]
    
    subgraph ParallelPhase ["Concurrent Execution Phase"]
        C["RAG / Threat Intelligence Agent"]
        D["Evidence Interpretation Agent (SHAP)"]
    end
    
    B --> ParallelPhase
    
    ParallelPhase --> E["Risk Assessment Agent (0-100 Score)"]
    E --> F["Mitigation Planning Agent"]
    F --> G["Validation Gatekeeper Agent"]
    G --> H["Report Synthesis Agent"]
    H --> I["Telemetry & Execution Trace Logging"]
    I --> J["Final Structured Incident Report"]
```

---

## 2. Agent Responsibilities & Specifications

### 2.1 RAG / Threat Intelligence Agent (`app/agents/rag_agent.py`)
- **Purpose**: Retrieves versioned cybersecurity knowledge from a local database of 41 canonical MITRE ATT&CK and NIST entries.
- **Inputs**: `attack_type` (e.g., `DDoS-SYN_Flood`).
- **Processing**:
  - Exact match against 33 Stage 2 classes.
  - Canonical family alias normalization (e.g. `mirai-greeth_flood` $\rightarrow$ `Mirai Botnet`).
  - Lexical token similarity fallback.
- **Output**: MITRE Technique ID, Technique Name, Tactics, Typical Impact, Recommended Containment, and NIST Category.

### 2.2 Evidence Interpretation Agent (`app/agents/evidence_agent.py`)
- **Purpose**: Translates complex mathematical SHAP vectors into human-auditable security statements.
- **Inputs**: `top_features` list containing feature names, values, SHAP values, and directions.
- **Logic**:
  - Compares feature values against the genuine training baseline mean $\mu$.
  - Generates clear statements explaining whether abnormal values elevated or suppressed risk.
  - Includes methodology disclaimers regarding baseline deviations.

### 2.3 Risk Assessment Agent (`app/agents/risk_agent.py`)
- **Purpose**: Centralized, deterministic calculation of incident severity on a standardized **0.0 to 100.0** scale.
- **Inputs**: `confidence` (0.0-1.0), `stage1_prob`, `attack_type`, `packet_rate`, `occurrence_count`.
- **Formulation**:
  $$\text{Base Score} = \text{confidence} \times \text{Severity Weight} \times 100$$
  $$\text{Abnormality Boost} = \min(15, \log_{10}(\text{packet\_rate} + 1) \times 3)$$
  $$\text{Repeat Escalation} = \min(10, (\text{occurrence\_count} - 1) \times 2)$$
  $$\text{Risk Score} = \min(100.0, \text{Base Score} + \text{Abnormality Boost} + \text{Repeat Escalation})$$
- **Severity Thresholds**:
  - `Low`: $< 25.0$
  - `Medium`: $25.0 - 50.0$
  - `High`: $50.0 - 75.0$
  - `Critical`: $\ge 75.0$

### 2.4 Mitigation Planning Agent (`app/agents/mitigation_agent.py`)
- **Purpose**: Recommends safe, policy-driven containment actions.
- **Inputs**: `attack_type`, `risk_label`, `source_ip`.
- **Allowed Actions**: `isolate_device`, `block_source_ip`, `rate_limit_traffic`, `terminate_connection`.
- **Safety Preconditions**:
  - Disallows automatic containment on Critical systems without human approval (`human_approval_required: true`).
  - Records reversibility flags and rollback command templates.

### 2.5 Validation Gatekeeper Agent (`app/agents/validation_agent.py`)
- **Purpose**: Deterministic safety firewall preventing accidental denial-of-service against legitimate infrastructure.
- **Safety Invariants**:
  - **Loopback Protection**: Blocks any mitigation targeted at `127.0.0.1` or `::1`.
  - **Gateway Protection**: Blocks any mitigation targeting the default network router.
  - **Broadcast / Multicast Protection**: Rejects `255.255.255.255` and `224.0.0.0/4`.
  - **Evidence Grounding**: Verifies that proposed mitigations are justified by SHAP evidence.

### 2.6 Report Synthesis Agent (`app/agents/report_agent.py`)
- **Purpose**: Assembles executive summary narrative, investigation timeline, and operational action items.
- **Outputs**: Executive summary, analyst action checklist, attack vector description, and analysis caveats.

---

## 3. Telemetry Tracing & Latency Profiling

For every pipeline invocation:
1. A unique `run_id` (UUID) is generated.
2. Each agent execution records:
   - `agent_name`: Name of the executed agent
   - `status`: `success`, `failed`, or `fallback`
   - `latency_ms`: Execution time in milliseconds
   - `input_summary`: Key inputs provided
   - `output_summary`: Output highlights
3. Traces are stored in the `agent_execution_traces` database table and accessible via `GET /incidents/{id}/traces`.
