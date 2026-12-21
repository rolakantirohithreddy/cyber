# Contributing to KRONOS

Start with the [preview](README.md#try-the-preview) or [connected setup](docs/QUICKSTART.md). Feedback on installation, accessibility and missing documentation is welcome. Licensing is pending. Please wait for the licensing decision before submitting code for redistribution.

## A useful issue

Report one reproducible problem. Include the commit, OS, runtime versions, mode, expected behavior and observed result. Use fictional records. Follow [Security](SECURITY.md) for sensitive reports and the [Code of conduct](CODE_OF_CONDUCT.md) in all discussions.

## Local checks

From the repository root with the Python environment activated, run

```sh
python scripts/model.py --check
python -m unittest discover -s checks
python -m pytest backend/tests -q
cd frontend
npm ci
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:preview
```

Use a disposable environment for tests. The backend suite creates a temporary SQLite database and includes lab subprocesses and interface checks. Keep real SMTP credentials, API keys, packet captures and production databases out of the test environment. The preview test requires port 5173 to be free.

## Review process

Once licensing is settled, start from main on a topic branch. Keep behavioral changes small and add a regression test. Link the issue, explain the change, provide actual test results and include redacted screenshots for UI work. Document required configuration and rollback steps for deployment changes. A maintainer reviews the diff, CI results and safety impact before merging. Production credentials are never required for pull requests.
