# KRONOS web client

React 19, TypeScript and Vite. Use Node.js 22.12+ with the committed npm lockfile.

| Task | Command in frontend |
| --- | --- |
| Install | `npm ci` |
| Local fictional data | `npm run dev:preview` |
| Connected development | `npm run dev` with `VITE_API_BASE_URL=/api` |
| Lint and unit tests | `npm run lint` then `npm test` |
| Preview regression | `npx playwright install chromium` then `npm run test:preview` |
| Production | `npm run build` with the deployment API base |

[Preview tour](../docs/WALKTHROUGH.md) · [Connected setup](../docs/QUICKSTART.md) · [API mappings](src/api/mappings.ts)

Open http://127.0.0.1:5173/login. Production builds use connected mode. The preview has no real account or model. Keep secrets out of Vite variables. The separate `npm run test:e2e` suite requires a disposable connected test environment. Review its account and network requirements first. Earlier design reports under docs describe historical snapshots.
