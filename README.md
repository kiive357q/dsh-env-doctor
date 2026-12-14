# dsh-env-doctor

[English](README.md) · [简体中文](README.zh-CN.md)

**Cross-Platform Workspace Runtime, Manifest, Localhost Dev-Port & Secret-Hygiene Auditor for DeepSeek Harness (`0.2.2-rc.5+`).**

## Features

- **Toolchain Probe**: Detects `node`, `npm`, `pnpm`, `git`, `python`, `uv`, `cargo`, `go`, and `docker` concurrently with 2s timeouts.
- **Manifest & `.gitignore` Hygiene Audit**: Summarizes `package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, `Dockerfile`, and flags missing `.env` / `node_modules` ignore entries.
- **Zero-Echo Secret-Hygiene Scanner**: Scans bounded workspace text files for accidentally committed API keys, GitHub tokens, AWS keys, PEM private keys, and DB connection passwords—reporting **file + line + rule ID only**, never echoing raw secret values.
- **Pure-Node Dev-Port Probe**: Checks common localhost ports (`3000, 3001, 4000, 4010, 5173, 5432, 6379, 8000, 8080, 11434`) cross-platform via `node:net`.
- **One-Click Markdown Diagnostics Export** + Zero-Token `/env-doctor` & `/scan-secrets` slash commands.

## Install

Download `dsh-env-doctor-0.1.0.tgz` from [Releases](https://github.com/kiive357q/dsh-env-doctor/releases):

```bash
dsh plugin --profile desktop add ./dsh-env-doctor-0.1.0.tgz
```

## License

MIT © 2026 kiive357q
