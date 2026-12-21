# KRONOS

**Explainable incident triage for IoT networks**

[![CI](https://github.com/rolakantirohithreddy/cyber/actions/workflows/ci-cd.yml/badge.svg?branch=main)](https://github.com/rolakantirohithreddy/cyber/actions/workflows/ci-cd.yml)
[![Model](https://img.shields.io/badge/model-CICIoT2023%20%7C%20XGBoost-20665a)](docs/ML_MODEL.md)
[![Release](https://img.shields.io/badge/Stage%202-v3.0.0-31558c)](https://github.com/rolakantirohithreddy/cyber/releases/tag/v3.0.0)

KRONOS helps an analyst answer three questions about a suspicious network flow. What did the model predict? Which features contributed most? What evidence should a human review before acting?

[Try the preview](#try-the-preview) · [Run the API](docs/QUICKSTART.md) · [Deploy](DEPLOYMENT.md) · [Contribute](CONTRIBUTING.md)

![KRONOS analyst overview with incident and device summaries, using sample data](docs/screenshots/09-overview-prism-dark-desktop.png)

## Try the preview

Use Node.js 22.12+ and npm. The preview uses fictional data and needs no Python, account, model download or cloud key.

```sh
git clone https://github.com/rolakantirohithreddy/cyber.git
cd cyber/frontend
npm ci
npm run dev:preview
```

Open [the local sign-in page](http://127.0.0.1:5173/login) and choose **Open preview workspace**. Open an incident and compare its feature contributions with the agent evidence. Follow the [five-minute walkthrough](docs/WALKTHROUGH.md) for the full route. Stop Vite with Ctrl+C.

## What happens in connected mode?

| Capability | What to look for |
| --- | --- |
| Flow classification | A calibrated binary classifier checks 39 features. A second XGBoost model distinguishes 33 attack classes for flagged flows. |
| Explanation | SHAP values show which inputs influenced a prediction. They do not establish the cause of an incident. |
| Incident review | Six specialist modules assemble evidence, assess risk, propose a response, validate it and prepare a report. |
| Investigation | Inspect traces, record notes, review response history and export reports. |
| Deployment | React 19 and TypeScript use a FastAPI service backed by SQLite. Nginx proxies the container deployment. |

The agents are coordinated Python modules. The optional language provider is separate from the classification models. The training data comes from CICIoT2023. Results on lab traffic may differ from results on your network.

## Architecture

```mermaid
flowchart TD
  UI["React analyst workspace"] --> API["FastAPI"]
  API --> P["Direct flow prediction"]
  P --> M["Two-stage XGBoost"]
  S["Authorized telemetry or lab events"] --> D["Detection pipeline"]
  D --> M
  M --> E["SHAP explanation when requested"]
  D -->|Flagged flow| A["Incident agents"]
  E --> A
  A --> DB["SQLite incidents and reports"]
  DB --> API
  API --> UI
```

[Agent sequence and boundaries](docs/SYSTEM.md) · [Feature schema](docs/FEATURE_SCHEMA.md) · [Model notes](docs/ML_MODEL.md)

## Run and verify

The [connected setup](docs/QUICKSTART.md) covers the model, local account, API and frontend. The v4 source uses the [v3.0.0 model asset](https://github.com/rolakantirohithreddy/cyber/releases/tag/v3.0.0). The installer checks its digest before use. Production builds always use connected mode.

Use only systems and data you are authorized to monitor. Start with the preview or an isolated lab. Keep network discovery and host actions disabled on shared infrastructure. Review recommendations before acting. See [security reporting](SECURITY.md) and [deployment precautions](DEPLOYMENT.md).

## Project status

KRONOS is a research and teaching project. The [roadmap](ROADMAP.md) lists open work. [Release notes](CHANGELOG.md) distinguish the latest changes from earlier tags. Historical engineering reports in `docs/` describe earlier snapshots.

**Licensing is pending.** Public access alone does not grant general reuse rights. Code, model artifacts, artwork and third-party dependencies may have different rights holders.
