# Verification results

Verified on 26 November 2026 using Linux, Node.js 24.22.3, npm 11.19.1 and headless Chromium 141.0.7390.0. The browser suite served the compiled preview-mode frontend over HTTP. All screenshots show fictional data.

| Check | Result |
| --- | --- |
| npm install | Passed. Lockfile included. |
| npm run typecheck | Passed under TypeScript strict mode. |
| npm run lint | Passed. |
| npm test | 19 passed across schema, cross-record consistency, session/role handling, response transitions, date/number formatting, and isolated API transport/error cases. |
| npm run build | Passed. Vite emitted local assets and lazy route bundles. |
| npm run test:e2e | 14 passed, zero failed. Final run took 59.9 seconds. |
| Connected production build | Passed with VITE_WORKSPACE_MODE=connected in a separate output folder. |
| Connected browser guard smoke check | Passed. The homepage opened, preview entry controls were absent, an existing sample-admin browser session could not open the lab, and submitting sign-in reported the missing login mapping. |

## Browser workflows covered

1. Open the homepage without authenticating, scroll the public product story, explore selectable architecture and navigate to sign-in.
2. Follow a protected route to sign-in. Validate forms, inspect verification and recovery screens, and confirm preview credentials are never posted.
3. Inspect a filtered incident, export its PDF, review a mitigation, and confirm the sample action.
4. Check developer access in the analyst and laboratory personas. Exercise the dual-terminal display, dataset replay, transcript download and local capture header validation.
5. Ask the assistant about the current investigation and follow its evidence.
6. Use the console navigation, internal tabs, search, pagination and a persisted theme.
7. Open the public and console layouts at 1920 × 1080, 1440 × 900, 1366 × 768, 1024 × 768, 768 × 1024 and 390 × 844. Verify the mobile navigation and document width.
8. Capture all 18 requested views. Inspect the public design, authentication forms, both dashboard themes, investigation, response, network, reports, settings, assistant, lab and mobile compositions. The final mobile banner reserves a darker area for its heading.
9. Step through the selected monitoring fixture and filter the observed flows.

The suite checks for unexpected page and browser console errors. See tests/browser.spec.ts for exact assertions and screenshots/ for the final images.

## Verification boundary

The connected-mode smoke check used the intentionally unmapped adapter. It confirms the boundary between preview and backend access. End-to-end FastAPI authentication, email delivery, live network capture, model predictions, remote pairing, backend PDFs, provider responses, stream handshakes and physical response actions still require the existing backend. No production credentials or production records were used.
