# KRONOS — Multi-Agent Explainable Cybersecurity Incident Response Assistant

KRONOS is an intelligent, offline-capable Security Operations Center (SOC) assistant and intrusion detection system designed specifically for IoT networks. It features a two-stage XGBoost detection engine, SHAP tree explainability, a six-agent deterministic threat intelligence pipeline, virtual IoT simulation, and guarded host mitigation.

---

## Workspace Structure

The `security/` directory is the authoritative project root organized as follows:

```text
security/
├── backend/                       # Production FastAPI backend application
│   ├── app/
│   │   ├── main.py                # Application entrypoint & middleware
│   │   ├── config.py              # Centralized Pydantic application settings
│   │   ├── agents/                # 6-agent deterministic threat intelligence engine
│   │   │   ├── orchestrator.py    # Multi-threaded concurrent agent coordinator
│   │   │   ├── rag_agent.py       # Versioned threat intelligence retrieval (MITRE/NIST/CISA)
│   │   │   ├── risk_agent.py      # Deterministic 0-100 severity scoring
│   │   │   ├── evidence_agent.py  # SHAP explanation interpretation against baselines
│   │   │   ├── mitigation_agent.py# Allowlisted, reversible action plans
│   │   │   ├── validation_agent.py# Safety gatekeeper (protects loopback/gateways)
│   │   │   └── report_agent.py    # Executive incident summary synthesizer
│   │   ├── models/                # SQLAlchemy database models & Pydantic schemas
│   │   ├── routers/               # Modular API route controllers
│   │   ├── services/              # Core business logic services
│   │   │   ├── ml_model/          # ModelManager, two-stage XGBoost inference & SHAP
│   │   │   ├── detection/         # Unified detection pipeline & async queue
│   │   │   ├── mitigation/        # Host firewall mitigation engine (netsh/iptables)
│   │   │   ├── intelligence/      # AI SOC Assistant & dual-mode LLM provider
│   │   │   └── events.py          # Real-time Pub/Sub SSE event bus
│   │   ├── simulation/            # Virtual IoT Lab, Dataset Replay, PCAP analyzer
│   │   └── data/                  # Evaluation samples & 41-signature knowledge base
│   ├── tests/                     # 167 automated pytest unit, integration, and security tests
│   ├── requirements.txt           # Python backend dependencies
│   └── .env.example               # Template environment configuration
│
├── frontend/                      # Dedicated KRONOS web frontend
│   └── README.md                  # Frontend documentation and startup guidelines
│
├── docs/                          # Comprehensive technical documentation & specifications
│   ├── ARCHITECTURE.md            # System architecture and data flow diagrams
│   ├── API_CONTRACT.md            # OpenAPI schema contracts and error definitions
│   ├── ML_MODEL.md                # Two-stage XGBoost architecture & SHAP caching
│   ├── FEATURE_SCHEMA.md          # 39-feature CICIoT2023 dataset specification
│   ├── AGENT_WORKFLOW.md          # Multi-agent state machines and trace schemas
│   ├── SECURITY.md                # Threat model, RBAC policies & mitigation safety bounds
│   ├── DEMO_GUIDE.md              # Demonstration workflows and simulation scripts
│   ├── TEST_RESULTS.md            # Automated test suite coverage and benchmark results
│   └── IMPLEMENTATION_REPORT.md   # Architectural upgrade findings and certification
│
├── scripts/                       # Operational, testing, and diagnostic utilities
│   ├── diagnostics.py             # Pre-flight environment and ML model diagnostic suite
│   ├── fake_iot_camera.py         # Mock MJPEG IoT camera server for testing
│   └── baseline_traffic_generator.py # Benign HTTP traffic generator for laboratory testing
│
├── archive/                       # Safely archived legacy artifacts
│   └── legacy_root_npm/           # Legacy root-level package files
│
├── pytest.ini                     # Pytest configuration pointing to backend
├── .gitignore                     # Git ignore rules for virtualenvs, caches, logs, db
├── setup_env.ps1                  # Environment provisioning script
├── start_backend.ps1              # Dedicated FastAPI backend launcher
├── start_frontend.ps1             # Dedicated frontend launcher
├── start_kronos.ps1               # Combined full-stack launcher
├── run_tests.ps1                  # Automated test runner (167 tests)
├── run_diagnostics.ps1            # Pre-flight diagnostic runner
├── run_virtual_lab.ps1            # Virtual IoT laboratory scenario runner
└── run_demo.ps1                   # Interactive demonstration console
```

---

## Quick Start (PowerShell)

### 1. Environment Setup
```powershell
.\setup_env.ps1
```
*Creates the Python virtual environment (`.venv`), validates Python 3.14+, and installs all required dependencies.*

### 2. Pre-Flight Diagnostics
```powershell
.\run_diagnostics.ps1
```
*Validates the environment, verifies SHA-256 model checksums, checks Npcap driver availability, ensures database table integrity, and benchmarks ML inference.*

### 3. Run Automated Tests
```powershell
.\run_tests.ps1
```
*Runs all 167 automated pytest test cases.*

### 4. Start the Application
- **Backend Only**:
  ```powershell
  .\start_backend.ps1
  ```
  *Accessible at `http://127.0.0.1:8000` with Swagger docs at `http://127.0.0.1:8000/docs`.*

- **Frontend Only**:
  ```powershell
  .\start_frontend.ps1
  ```

- **Combined Full Stack**:
  ```powershell
  .\start_kronos.ps1
  ```

---

## Demonstration Scenarios

- **Virtual IoT Lab Demonstration**:
  ```powershell
  .\run_virtual_lab.ps1
  ```
- **Interactive Demonstration Console**:
  ```powershell
  .\run_demo.ps1
  ```
