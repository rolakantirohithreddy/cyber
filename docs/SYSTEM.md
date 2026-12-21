# How KRONOS reviews an incident

The React client has two data sources. Development preview reads local samples. Connected mode uses the [API adapter](../frontend/src/api/mappings.ts). In Docker, Nginx strips the /api prefix before forwarding requests to FastAPI.

## From detection to report

```mermaid
flowchart TD
  D["Flagged detection"] --> R["Retrieve knowledge"]
  D --> E["Collect evidence"]
  R --> K["Assess risk"]
  E --> K
  K --> M["Propose mitigation"]
  M --> V["Validate recommendation"]
  V --> P["Generate report"]
  P --> I["Persist incident"]
  I --> H["Analyst review"]
```

[Detection pipeline](../backend/app/services/detection/pipeline_service.py) runs the model and coordinates immediate or queued investigation. [Orchestrator](../backend/app/agents/orchestrator.py) runs retrieval and evidence collection concurrently and records timing and fallback states. A trace marked as a fallback deserves manual review. The direct prediction API returns a classification and does not run the full incident workflow.

## Trust boundaries

- Treat telemetry as untrusted input. Keep raw device identifiers and packet captures out of bug reports.
- Only load approved model artifacts. Keep the model mount read-only and verify the release digest.
- Keep provider keys on the server. Review what information leaves your deployment before configuring external providers.
- A recommendation needs human review. Monitor only authorized networks. Use cloud mode for shared deployments.
- Keep one backend worker with this SQLite and in-memory queue design. Back up the database and test restoration before upgrades.
