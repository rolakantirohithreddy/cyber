# KRONOS PRISM

A standalone React + TypeScript frontend for the KRONOS explainable IoT security platform. Opening `/` shows the public website. Choose **Open Preview Workspace** to explore the eight console modules immediately. All preview observations come from one fictional workspace dated 25 November 2026.

## Run on Windows

1. Extract the ZIP. Open the folder containing `package.json`.
2. Use Node.js **22.12 or newer** and npm.
3. From PowerShell or Command Prompt, run the commands below. Open the local address printed by Vite, normally `http://localhost:5173`.

```powershell
npm install
npm run dev
```

You can also double-click **start-windows.cmd**. It installs the locked dependencies on first run and opens the browser. The first install needs internet access. Fonts, artwork, sample data and the sample assistant are local after installation. No GPU, Docker, API keys, email account or model download is needed for the preview.

## Tour the preview

- **Homepage** — scroll through the platform, select an architecture stage, inspect a SHAP contribution and explore the console illustration.
- **Overview** — change the date range, inspect the traffic bars, open System vitals or select an incident.
- **Network and Live Monitoring** — select the Atrium Camera, follow its incident link, then step through an observation fixture.
- **Threats & Incidents and Response Center** — open `INC-1042`, review the explanation, add a fictional note, confirm a sample recommendation and inspect its history.
- **AI Intelligence and Reports & History** — follow the agent dependencies, inspect model information and download an incident PDF.
- **Settings** — choose a theme. For laboratory review, use **Administration → Switch to lab reviewer → Developer Tools → Virtual IoT lab**.
- **Ask PRISM** — open the assistant in an investigation to see a sample response with a link to its evidence.

Press **Ctrl+K** (or **Cmd+K**) inside the console to search modules, devices and incidents. Click the profile menu to sign out.

## Build and test

```powershell
npm run typecheck
npm run lint
npm test
npm run build
npm run preview
```

For browser tests, use the default preview configuration and install Playwright's Chromium once.

```powershell
npx playwright install chromium
npm run test:e2e
```

The suite starts its own local server. Use `KRONOS_TEST_BASE_URL` to point it at an existing preview and `KRONOS_CHROMIUM_PATH` to select an installed Chromium executable. The screenshot test writes views into `screenshots/`. Serve a production build over HTTP(S) with SPA history fallback to `index.html`.

## Connect your backend

Keep the extracted frontend in its own folder while evaluating it. For integration from your `security/` project root, compare `backend/` with the frontend adapter before copying changes to `frontend/`. Read **docs/BACKEND_INTEGRATION.md** and **docs/API_CONTRACT.md** first. The package includes no verified FastAPI paths. Setting an address alone leaves operations unmapped.

## Package map

| Location | Contents |
| --- | --- |
| `src/public`, `src/auth` | Public site, knowledge pages and authentication screens |
| `src/Shell.tsx`, `src/Overview.tsx` | Authenticated navigation, search and dashboard |
| `src/network`, `src/investigate`, `src/analysis`, `src/personal`, `src/lab` | Console workflows |
| `src/api`, `src/state.tsx` | Central transport, mapping registry, schemas, session and workspace state |
| `src/visuals`, `public/art` | Local diagrams and original prism artwork |
| `src/data`, `src/preview` | Typed view models, sample dataset and local state changes |
| `docs`, `tests`, `screenshots` | Integration guide, design system, limits, recorded checks and browser captures |
