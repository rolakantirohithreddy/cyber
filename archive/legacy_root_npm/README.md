# Archived Root npm Package Files

## Context
These files (`package.json` and `package-lock.json`) were originally created in the project root during an initial commit where `npm install resend` was run.

## Audit Findings
1. The KRONOS backend is purely Python-based and uses the `resend` Python package specified in `backend/requirements.txt`.
2. No operational scripts, build steps, or backend runtime components utilize Node.js or `resend` from npm in the root directory.
3. The planned frontend will reside exclusively in `frontend/` with its own isolated `package.json`, `node_modules/`, and build configuration.

To keep the root workspace clean and maintain separation of concerns between backend and frontend, these legacy root package manifests are archived here for reference.
