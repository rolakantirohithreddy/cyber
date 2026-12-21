# Five-minute analyst walkthrough

Use the [development preview](../README.md#try-the-preview). Each example uses fictional data. No real capture, authenticated API or live response action is demonstrated.

1. **Overview** — Open the preview workspace. Pick a high-severity incident and note its device and timestamp.
2. **Incidents** — Open the record in the incident list. Compare the predicted class, confidence and feature contributions. A high score still needs supporting evidence.
3. **Intelligence** — Inspect the agent view. Identify one observation supporting the risk rating and one uncertainty you would check before acting.
4. **Response** — Review the recommended action and scope. Identify which other devices might be affected. Leave live changes disabled.
5. **Reports** — Review the information available for handoff. A useful report includes time, observed evidence, model limitations and the human decision.

| Investigation | Agent traces |
| --- | --- |
| ![Feature contributions for a sample incident](screenshots/12-threat-investigation-shap-desktop.png) | ![Agent execution views](screenshots/14-ai-intelligence-agents-desktop.png) |

These screenshots come from the repository's existing design gallery. Layouts may vary. To verify inference against real model files, use the [connected setup](QUICKSTART.md) and run the backend tests in [Contributing](../CONTRIBUTING.md).
