// src/doctor.mjs
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import { extname, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
var execFileAsync = promisify(execFile);
var SKIP_DIRS = /* @__PURE__ */ new Set([".git", "node_modules", ".venv", "venv", "__pycache__", ".cache", "dist", "build", "target", ".next"]);
var TEXT_EXTS = /* @__PURE__ */ new Set([".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".json", ".yml", ".yaml", ".toml", ".env", ".md", ".txt", ".sh", ".ps1", ".ini", ".cfg", ".conf", ".go", ".rs", ".java", ".rb", ".php"]);
var DEFAULT_DEV_PORTS = Object.freeze([
  { port: 3e3, label: "Web Dev (3000)" },
  { port: 3001, label: "Alt Dev (3001)" },
  { port: 4e3, label: "Gateway / GraphQL (4000)" },
  { port: 4010, label: "llama-swap (4010)" },
  { port: 5173, label: "Vite (5173)" },
  { port: 5432, label: "PostgreSQL (5432)" },
  { port: 6379, label: "Redis (6379)" },
  { port: 8e3, label: "API / FastAPI (8000)" },
  { port: 8080, label: "HTTP Alt (8080)" },
  { port: 11434, label: "Ollama (11434)" }
]);
var SECRET_RULES = Object.freeze([
  { id: "openai_style_key", severity: "high", pattern: /\bsk-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{24,}\b/ },
  { id: "github_token", severity: "high", pattern: /\bgh[pousr]_[A-Za-z0-9]{25,}\b/ },
  { id: "aws_access_key", severity: "high", pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { id: "pem_private_key", severity: "high", pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { id: "platform_token", severity: "high", pattern: /(?:\bxox[baprs]-[A-Za-z0-9-]{20,}\b|\bhf_[A-Za-z0-9]{24,}\b|\bAIza[0-9A-Za-z_-]{35}\b)/ },
  { id: "db_url_password", severity: "medium", pattern: /\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s/]+:[^@\s/]{6,}@[^\s/]+/i }
]);
function parseEnvKeys(text) {
  const keys = /* @__PURE__ */ new Set();
  for (const line of String(text || "").split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (m) keys.add(m[1]);
  }
  return [...keys].sort();
}
async function auditEnvDrift(cwd) {
  const root = resolve(String(cwd || process.cwd()));
  const envPath = join(root, ".env");
  const exampleCandidates = [".env.example", ".env.sample", ".env.template"];
  const exampleFile = exampleCandidates.find((f) => existsSync(join(root, f))) || null;
  const hasEnv = existsSync(envPath);
  if (!hasEnv && !exampleFile) {
    return { present: false, envFile: null, exampleFile: null, missingInEnv: [], undocumentedInExample: [] };
  }
  const envKeys = hasEnv ? parseEnvKeys(await readFile(envPath, "utf8")) : [];
  const exKeys = exampleFile ? parseEnvKeys(await readFile(join(root, exampleFile), "utf8")) : [];
  const envSet = new Set(envKeys);
  const exSet = new Set(exKeys);
  return {
    present: true,
    envFile: hasEnv ? ".env" : null,
    exampleFile,
    envKeyCount: envKeys.length,
    exampleKeyCount: exKeys.length,
    missingInEnv: exKeys.filter((k) => !envSet.has(k)),
    undocumentedInExample: hasEnv && exampleFile ? envKeys.filter((k) => !exSet.has(k)) : []
  };
}
async function probeBinary(cmd, args = ["--version"]) {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, { timeout: 2e3, windowsHide: true });
    const line = (stdout || stderr || "").split(/\r?\n/).find((l) => l.trim())?.trim() || "installed";
    return { name: cmd, available: true, version: line.slice(0, 80) };
  } catch {
    return { name: cmd, available: false, version: null };
  }
}
async function probeToolchains() {
  const candidates = [
    ["node", ["--version"]],
    ["npm", ["--version"]],
    ["pnpm", ["--version"]],
    ["git", ["--version"]],
    ["python", ["--version"]],
    ["uv", ["--version"]],
    ["cargo", ["--version"]],
    ["go", ["version"]],
    ["docker", ["--version"]]
  ];
  return Promise.all(candidates.map(([c, a]) => probeBinary(c, a)));
}
async function probePort(port, host = "127.0.0.1", timeoutMs = 150) {
  return new Promise((done) => {
    const sock = new net.Socket();
    let settled = false;
    const finish = (open) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      done(open);
    };
    sock.setTimeout(timeoutMs);
    sock.once("connect", () => finish(true));
    sock.once("timeout", () => finish(false));
    sock.once("error", () => finish(false));
    sock.connect(port, host);
  });
}
async function scanDevPorts(ports = DEFAULT_DEV_PORTS) {
  const checks = await Promise.all(
    ports.map(async (item) => ({ ...item, open: await probePort(item.port) }))
  );
  return checks.filter((c) => c.open);
}
async function inspectManifests(cwd) {
  const root = resolve(String(cwd || process.cwd()));
  const manifests = [];
  const hygieneWarnings = [];
  const pkgPath = join(root, "package.json");
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(await readFile(pkgPath, "utf8"));
      manifests.push({
        type: "node",
        file: "package.json",
        name: pkg.name || "(unnamed)",
        version: pkg.version || "-",
        scripts: Object.keys(pkg.scripts || {}),
        dependencies: Object.keys(pkg.dependencies || {}).length,
        devDependencies: Object.keys(pkg.devDependencies || {}).length
      });
    } catch {
      hygieneWarnings.push("package.json exists but could not be parsed as valid JSON.");
    }
  }
  for (const [type, file] of [["python", "pyproject.toml"], ["python-req", "requirements.txt"], ["rust", "Cargo.toml"], ["go", "go.mod"], ["docker", "Dockerfile"]]) {
    if (existsSync(join(root, file))) manifests.push({ type, file });
  }
  const giPath = join(root, ".gitignore");
  if (existsSync(giPath)) {
    const gi = await readFile(giPath, "utf8");
    if (existsSync(join(root, ".env")) && !/^\s*\.env\b/m.test(gi)) {
      hygieneWarnings.push(".env exists in workspace root but is NOT explicitly listed in .gitignore.");
    }
    if (existsSync(pkgPath) && !/node_modules/.test(gi)) {
      hygieneWarnings.push("package.json detected but node_modules is missing from .gitignore.");
    }
  } else if (existsSync(join(root, ".git"))) {
    hygieneWarnings.push("Git repository has no .gitignore file.");
  }
  return { root, manifests, hygieneWarnings };
}
async function scanWorkspaceSecrets(cwd, { maxFiles = 400, maxFileBytes = 256 * 1024 } = {}) {
  const root = resolve(String(cwd || process.cwd()));
  const findings = [];
  let scannedFiles = 0;
  async function walk(dir) {
    if (scannedFiles >= maxFiles) return;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (scannedFiles >= maxFiles) return;
      if (SKIP_DIRS.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile()) {
        const ext = extname(entry.name).toLowerCase();
        const isDotEnv = entry.name === ".env" || entry.name.startsWith(".env.");
        if (!isDotEnv && !TEXT_EXTS.has(ext)) continue;
        let info;
        try {
          info = await stat(full);
        } catch {
          continue;
        }
        if (info.size > maxFileBytes || info.size === 0) continue;
        scannedFiles += 1;
        let content;
        try {
          content = await readFile(full, "utf8");
        } catch {
          continue;
        }
        const lines = content.split(/\r?\n/);
        for (let idx = 0; idx < lines.length; idx += 1) {
          const line = lines[idx];
          for (const rule of SECRET_RULES) {
            if (rule.pattern.test(line)) {
              findings.push({
                file: relative(root, full).replaceAll("\\", "/"),
                line: idx + 1,
                rule: rule.id,
                severity: rule.severity
              });
            }
          }
        }
      }
    }
  }
  await walk(root);
  return { root, scannedFiles, count: findings.length, findings };
}
function formatDoctorMarkdown(report) {
  const lines = [
    `# Workspace Diagnostics (${report.workspace.root})`,
    `- **Host**: ${report.host.platform} ${report.host.arch} \xB7 Node ${report.host.node} \xB7 Free RAM ${report.host.freeRamGb}/${report.host.totalRamGb} GB`,
    `- **Detected Manifests**: ${report.workspace.manifests.map((m) => m.file).join(", ") || "None"}`,
    `- **Toolchains**: ${report.toolchains.filter((t) => t.available).map((t) => `${t.name} (${t.version})`).join(", ") || "None"}`,
    `- **Active Local Dev Ports**: ${report.openPorts.map((p) => `${p.port} (${p.label})`).join(", ") || "None"}`,
    `- **Secret Hygiene Scan**: ${report.secrets.count} finding(s) across ${report.secrets.scannedFiles} file(s)`
  ];
  if (report.workspace.hygieneWarnings.length) {
    lines.push("\n## Hygiene Warnings");
    for (const w of report.workspace.hygieneWarnings) lines.push(`- ${w}`);
  }
  if (report.secrets.findings.length) {
    lines.push("\n## Potential Secret Leaks (Redacted)");
    for (const f of report.secrets.findings.slice(0, 25)) {
      lines.push(`- [${f.severity.toUpperCase()}] \`${f.file}:${f.line}\` \u2014 ${f.rule}`);
    }
  }
  return lines.join("\n");
}
async function generateDoctorReport(cwd) {
  const [toolchains, workspace, openPorts, secrets, envDrift] = await Promise.all([
    probeToolchains(),
    inspectManifests(cwd),
    scanDevPorts(),
    scanWorkspaceSecrets(cwd),
    auditEnvDrift(cwd)
  ]);
  const report = {
    ok: true,
    checkedAt: (/* @__PURE__ */ new Date()).toISOString(),
    host: {
      platform: process.platform,
      arch: process.arch,
      node: process.version,
      cpus: os.cpus().length,
      freeRamGb: Number((os.freemem() / 1024 ** 3).toFixed(2)),
      totalRamGb: Number((os.totalmem() / 1024 ** 3).toFixed(2))
    },
    toolchains,
    workspace,
    envDrift,
    openPorts,
    secrets
  };
  return { ...report, markdown: formatDoctorMarkdown(report) };
}

// src/index.mjs
var name = "env-doctor";
var inject = ["webServer"];
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store"
  });
  res.end(body);
}
async function apply(ctx) {
  const defaultCwd = () => process.env.DSH_ENV_DOCTOR_CWD || process.cwd();
  ctx.effect(() => ctx.webServer.register({
    kind: "prefix",
    path: "/env-doctor-api",
    handler: async (req, res) => {
      try {
        const url = new URL(req.url, "http://127.0.0.1");
        const sub = url.pathname.slice("/env-doctor-api".length) || "/";
        const target = url.searchParams.get("cwd") || defaultCwd();
        if (req.method === "GET" && sub === "/report") {
          sendJson(res, 200, await generateDoctorReport(target));
          return;
        }
        if (req.method === "GET" && sub === "/secrets") {
          sendJson(res, 200, { ok: true, ...await scanWorkspaceSecrets(target) });
          return;
        }
        if (req.method === "GET" && sub === "/env-drift") {
          sendJson(res, 200, { ok: true, ...await auditEnvDrift(target) });
          return;
        }
        if (req.method === "GET" && sub === "/ports") {
          const rawPorts = String(url.searchParams.get("ports") || "").split(",").map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n >= 1 && n <= 65535).slice(0, 20);
          const results = await Promise.all(rawPorts.map(async (port) => ({ port, open: await probePort(port) })));
          sendJson(res, 200, { ok: true, results });
          return;
        }
        sendJson(res, 404, { ok: false, error: `Unknown endpoint: ${sub}` });
      } catch (error) {
        sendJson(res, 400, { ok: false, error: String(error?.message ?? error) });
      }
    }
  }), "env-doctor: http api");
  ctx.inject(["commands"], (cmdCtx) => {
    const commands = cmdCtx.commands;
    if (!commands || typeof commands.register !== "function") return;
    cmdCtx.effect(() => commands.register({
      name: "env-doctor",
      description: "Audit workspace runtimes, manifests, localhost dev ports, and secret hygiene (zero tokens)",
      input: "[workspace-path]",
      handler: async (inv) => {
        const target = String(inv?.rawInput ?? "").trim() || defaultCwd();
        try {
          const report = await generateDoctorReport(target);
          return { kind: report.secrets.count > 0 ? "error" : "success", text: report.markdown };
        } catch (err) {
          return { kind: "error", text: `Env Doctor failed: ${err.message}` };
        }
      }
    }), "env-doctor: /env-doctor");
    cmdCtx.effect(() => commands.register({
      name: "scan-secrets",
      description: "Scan workspace text files for accidentally committed API keys or private keys (redacted output)",
      input: "[workspace-path]",
      handler: async (inv) => {
        const target = String(inv?.rawInput ?? "").trim() || defaultCwd();
        try {
          const res = await scanWorkspaceSecrets(target);
          if (!res.count) {
            return { kind: "success", text: `Clean: 0 secret patterns found across ${res.scannedFiles} file(s).` };
          }
          const lines = res.findings.slice(0, 25).map((f) => `\u2022 [${f.severity.toUpperCase()}] ${f.file}:${f.line} (${f.rule})`);
          return { kind: "error", text: `Found ${res.count} potential secret(s) across ${res.scannedFiles} file(s):
${lines.join("\n")}` };
        } catch (err) {
          return { kind: "error", text: `Secret scan failed: ${err.message}` };
        }
      }
    }), "env-doctor: /scan-secrets");
    cmdCtx.effect(() => commands.register({
      name: "check-port",
      description: "Check if one or more localhost TCP ports are listening: /check-port 3000 4000 (zero tokens)",
      input: "<port> [port2 ...]",
      handler: async (inv) => {
        const ports = String(inv?.rawInput ?? "").trim().split(/[\s,]+/).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 65535).slice(0, 12);
        if (!ports.length) return { kind: "error", text: "Usage: /check-port <port> [port2 ...]" };
        const rows = await Promise.all(ports.map(async (p) => `\u2022 127.0.0.1:${p} \u2014 ${await probePort(p) ? "LISTENING" : "closed"}`));
        return { kind: "success", text: rows.join("\n") };
      }
    }), "env-doctor: /check-port");
  });
}
export {
  apply,
  inject,
  name
};
//# sourceMappingURL=index.js.map
