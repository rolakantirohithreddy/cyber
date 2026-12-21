# Changelog

## Unreleased

- Added a development-only analyst preview entry point and Chromium smoke test.
- Added checksum-verified model setup and corrected readiness checks and model initialization retries.
- Updated frontend dependencies and made Vite local-only by default.
- Added pull request checks, guarded deployment inputs and required pinned EC2 host keys. Configure EC2_KNOWN_HOSTS before deploying or rolling back.
- Revised setup, architecture, troubleshooting and contribution guidance.

## [v4.0.0](https://github.com/rolakantirohithreddy/cyber/tree/v4.0.0)

The AWS deployment snapshot includes Docker Compose, Nginx, deployment scripts and GitHub Actions workflows.

## [v3.0.0](https://github.com/rolakantirohithreddy/cyber/releases/tag/v3.0.0)

The model release provides the external Stage 2 classifier used by v4.
