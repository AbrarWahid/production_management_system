# Security policy

## Reporting a vulnerability

Use GitHub private vulnerability reporting if enabled. Otherwise contact the maintainer privately through a published contact method. If none exists, request a private channel without disclosing details publicly.

Include affected commit or version, impact and reproducible steps using synthetic data. Never publish credentials, payment records, personal information or exploitable details.

## Support status

The project is under development; no supported production release or patch schedule is promised.

## Deployment precautions

Use unique secrets, set APP_DEBUG=false outside local development, enforce HTTPS, review role and record-level authorization, protect uploaded payment evidence and generated documents, and never deploy predictable seed accounts. Audit dependencies and the complete Git history before public release.
