# Security policy

The main branch is the current maintenance target. Older tags have no guaranteed backports.

## Private reporting

Use [GitHub private vulnerability reporting](https://github.com/rolakantirohithreddy/cyber/security/advisories/new) if enabled. If unavailable, open an issue asking only for a private contact channel. Do not include vulnerability details in a public issue, screenshot, pull request or log.

In private, describe the affected commit, impact, environment, expected behavior and a minimal example using synthetic data. Remove tokens, device identifiers, packet captures, addresses and personal information. Coordinate publication with the maintainer. There is no guaranteed response time.

## Operator checklist

- Monitor only authorized systems. Start with the offline preview. Keep cloud mode enabled for shared deployments.
- Use unique server secrets, restricted network access, trusted model files and TLS. Keep generated databases and backups private.
- If a credential was ever committed, revoke or rotate it immediately. Review repository history, logs, releases and forks before deciding on any history rewrite.
- Review [runtime safeguards](docs/SECURITY.md) and the [deployment checklist](DEPLOYMENT.md). Report any mismatch privately.
