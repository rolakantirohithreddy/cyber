# Exploring the Preview Workspace

Run `npm install` and `npm run dev` in the extracted project folder. Open the address printed by Vite. The public homepage lets you explore the platform before signing in. Select **Open Preview Workspace** to enter as **Preview Analyst**.

Preview is the default. If you have configured connected mode previously, set `VITE_WORKSPACE_MODE=preview` in your local `.env.local` and restart Vite. To serve a previously built application with a different mode, rebuild it.

## Follow the Atrium Camera incident

1. Open **Threats & Incidents** at `/app/incidents`. Search for **INC-1042** and open **Traffic flood**. Its device is **Atrium Camera** (`CAM-04`), its source is **Virtual device**, and its detection time is **25 November 2026 at 11:42 UTC**.
2. Review the two model decisions. Stage 1 marks the observation suspicious. Stage 2 identifies flood-like traffic. The sample confidence is **94.2%**. The sample risk score is **78 out of 100**. They describe different things.
3. Inspect the feature contributions. Packet rate raises the illustrated class margin, while mean packet size lowers it. These selected contributions use the model’s example log-odds scale. A point on this chart is a different unit from a confidence percentage.
4. Open the agent findings, trace the evidence to `CAM-04` and `KB-1498`, and read the uncertainty note. A software rollout can also cause a burst. Record your proposed check as a fictional investigation note.
5. Select **Review mitigation** to open **Response Center**. Find **Limit traffic to the virtual camera** (`REC-210`). Approve it, confirm the decision, then inspect the new state before choosing **Execute authorized action**. The **Rollback** control becomes available after application. Every action in this walkthrough changes a local example record.
6. Return to the same incident and choose **Export incident PDF**. Open **Reports & History** to review the incident and response history. Open the assistant from the investigation and ask, “What does the SHAP chart mean?” Its sample answer links back to this incident.

## Read time and provenance

The sample workspace is anchored at **25 November 2026, 12:00 UTC**. Interpret a relative dashboard date range against that snapshot. The historical flow windows, device relationships, classifications, confidence values, agent durations, reports and assistant replies are illustrative. The dataset contains no live observations, trained model outputs or project evaluation scores.

Configured topology links come from the sample dataset. Source labels distinguish virtual devices, dataset replay and offline captures. An online status belongs to the recorded snapshot. It does not establish a connection to a device on your network.

## Try the laboratory

Open **Settings → Administration → Switch to lab reviewer**, then choose **Developer Tools**. The analyst’s sidebar keeps the laboratory hidden. The lab reviewer can open:

| Workspace | Route | Preview interaction |
| --- | --- | --- |
| Virtual IoT Lab | `/app/developer/lab` | Start the virtual device and monitoring, run the approved heartbeat check and inspect the recorded terminal sequence. |
| Dataset Replay | `/app/developer/replay` | Play four deterministic observations, pause the sequence or reset it. |
| PCAP inspection | `/app/developer/pcap` | Select a capture to inspect supported file header metadata locally. |

**Switch to analyst** returns to the default role. A preview persona is a local view selection. In connected mode the server-issued role and laboratory permission govern access. Backend authorization is required for every operation.

## What stays in the browser

The preview identity lives in session storage and survives a refresh of the tab. The site uses its own local storage keys for sample workspace edits, applicable preferences and preview assistant conversations. Signing out ends the preview session. Browser storage can still contain previously entered sample material. Use fictional information when adding notes or chat messages.

For a fresh sample without disturbing another session, open the same local address in a new private browsing window. To reset an existing profile, use your browser’s site-data controls for this local address. Clearing the site's data also clears its saved preferences.

The preview makes no backend API calls. Its authentication forms can be inspected without sending credentials or email. Lab controls, response approvals and assistant replies operate on deterministic sample material. The public teaching exhibits are fixed illustrations in both modes. The connected console loads backend data through the adapter and surfaces configuration or request errors.
