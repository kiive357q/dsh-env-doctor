# Changelog

## v0.2.0 (2026-12-14)
- **Zero-Echo `.env` vs `.env.example` Key Drift Auditor (`auditEnvDrift` + `GET /env-doctor-api/env-drift`)**: Flags missing required keys and undocumented keys without ever echoing secret values.
- **Custom Port Probe API & `/check-port` Command**: Check arbitrary localhost TCP ports (`GET /env-doctor-api/ports?ports=3000,4000` or `/check-port 3000 4000`).
- **Expanded Secret Hygiene Rules**: Added Slack (`xox*-`), HuggingFace (`hf_`), and Google API (`AIza...`) token patterns.

## v0.1.0 (2026-12-14)
- Initial release of `dsh-env-doctor` with toolchain probe, manifest audit, localhost dev port scanner, zero-echo secret scanner, Markdown export, `/env-doctor`, and `/scan-secrets`.
