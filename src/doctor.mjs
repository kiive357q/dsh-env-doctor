/**
 * Cross-platform workspace runtime, manifest, dev-port, and secret-hygiene diagnostics.
 * Never echoes raw secret values in findings.
 */

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import { extname, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const SKIP_DIRS = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', '.cache', 'dist', 'build', 'target', '.next']);
const TEXT_EXTS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '.json', '.yml', '.yaml', '.toml', '.env', '.md', '.txt', '.sh', '.ps1', '.ini', '.cfg', '.conf', '.go', '.rs', '.java', '.rb', '.php']);

export const DEFAULT_DEV_PORTS = Object.freeze([
  { port: 3000, label: 'Web Dev (3000)' },
  { port: 3001, label: 'Alt Dev (3001)' },
  { port: 4000, label: 'Gateway / GraphQL (4000)' },
  { port: 4010, label: 'llama-swap (4010)' },
  { port: 5173, label: 'Vite (5173)' },
  { port: 5432, label: 'PostgreSQL (5432)' },
  { port: 6379, label: 'Redis (6379)' },
  { port: 8000, label: 'API / FastAPI (8000)' },
  { port: 8080, label: 'HTTP Alt (8080)' },
  { port: 11434, label: 'Ollama (11434)' },
]);

const SECRET_RULES = Object.freeze([
  { id: 'openai_style_key', severity: 'high', pattern: /\bsk-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{24,}\b/ },
  { id: 'github_token', severity: 'high', pattern: /\bgh[pousr]_[A-Za-z0-9]{25,}\b/ },
  { id: 'aws_access_key', severity: 'high', pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { id: 'pem_private_key', severity: 'high', pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { id: 'platform_token', severity: 'high', pattern: /(?:\bxox[baprs]-[A-Za-z0-9-]{20,}\b|\bhf_[A-Za-z0-9]{24,}\b|\bAIza[0-9A-Za-z_-]{35}\b)/ },
  { id: 'db_url_password', severity: 'medium', pattern: /\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s/]+:[^@\s/]{6,}@[^\s/]+/i },
]);

export function parseEnvKeys(text) {
  const keys = new Set();
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (m) keys.add(m[1]);
  }
  return [...keys].sort();
}

export async function auditEnvDrift(cwd) {
  const root = resolve(String(cwd || process.cwd()));
  const envPath = join(root, '.env');
  const exampleCandidates = ['.env.example', '.env.sample', '.env.template'];
  const exampleFile = exampleCandidates.find((f) => existsSync(join(root, f))) || null;
  const hasEnv = existsSync(envPath);
  if (!hasEnv && !exampleFile) {
    return { present: false, envFile: null, exampleFile: null, missingInEnv: [], undocumentedInExample: [] };
  }
  const envKeys = hasEnv ? parseEnvKeys(await readFile(envPath, 'utf8')) : [];
  const exKeys = exampleFile ? parseEnvKeys(await readFile(join(root, exampleFile), 'utf8')) : [];
  const envSet = new Set(envKeys);
  const exSet = new Set(exKeys);
  return {
    present: true,
    envFile: hasEnv ? '.env' : null,
    exampleFile,
    envKeyCount: envKeys.length,
    exampleKeyCount: exKeys.length,
    missingInEnv: exKeys.filter((k) => !envSet.has(k)),
    undocumentedInExample: hasEnv && exampleFile ? envKeys.filter((k) => !exSet.has(k)) : [],
  };
}

async function probeBinary(cmd, args = ['--version']) {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, { timeout: 2000, windowsHide: true });
    const line = (stdout || stderr || '').split(/\r?\n/).find((l) => l.trim())?.trim() || 'installed';
    return { name: cmd, available: true, version: line.slice(0, 80) };
  } catch {
    return { name: cmd, available: false, version: null };
  }
}

export async function probeToolchains() {
  const candidates = [
    ['node', ['--version']],
    ['npm', ['--version']],
    ['pnpm', ['--version']],
    ['git', ['--version']],
    ['python', ['--version']],
    ['uv', ['--version']],
    ['cargo', ['--version']],
    ['go', ['version']],
    ['docker', ['--version']],
  ];
  return Promise.all(candidates.map(([c, a]) => probeBinary(c, a)));
}

export async function probePort(port, host = '127.0.0.1', timeoutMs = 150) {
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
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
    sock.connect(port, host);
  });
}

export async function scanDevPorts(ports = DEFAULT_DEV_PORTS) {
  const checks = await Promise.all(
    ports.map(async (item) => ({ ...item, open: await probePort(item.port) })),
  );
  return checks.filter((c) => c.open);
}

export async function inspectManifests(cwd) {
  const root = resolve(String(cwd || process.cwd()));
  const manifests = [];
  const hygieneWarnings = [];

  const pkgPath = join(root, 'package.json');
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(await readFile(pkgPath, 'utf8'));
      manifests.push({
        type: 'node',
        file: 'package.json',
        name: pkg.name || '(unnamed)',
        version: pkg.version || '-',
        scripts: Object.keys(pkg.scripts || {}),
        dependencies: Object.keys(pkg.dependencies || {}).length,
        devDependencies: Object.keys(pkg.devDependencies || {}).length,
      });
    } catch {
      hygieneWarnings.push('package.json exists but could not be parsed as valid JSON.');
    }
  }

  for (const [type, file] of [['python', 'pyproject.toml'], ['python-req', 'requirements.txt'], ['rust', 'Cargo.toml'], ['go', 'go.mod'], ['docker', 'Dockerfile']]) {
    if (existsSync(join(root, file))) manifests.push({ type, file });
  }

  const giPath = join(root, '.gitignore');
  if (existsSync(giPath)) {
    const gi = await readFile(giPath, 'utf8');
    if (existsSync(join(root, '.env')) && !/^\s*\.env\b/m.test(gi)) {
      hygieneWarnings.push('.env exists in workspace root but is NOT explicitly listed in .gitignore.');
    }
    if (existsSync(pkgPath) && !/node_modules/.test(gi)) {
      hygieneWarnings.push('package.json detected but node_modules is missing from .gitignore.');
    }
  } else if (existsSync(join(root, '.git'))) {
    hygieneWarnings.push('Git repository has no .gitignore file.');
  }

  return { root, manifests, hygieneWarnings };
}

export async function scanWorkspaceSecrets(cwd, { maxFiles = 400, maxFileBytes = 256 * 1024 } = {}) {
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
        const isDotEnv = entry.name === '.env' || entry.name.startsWith('.env.');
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
          content = await readFile(full, 'utf8');
        } catch {
          continue;
        }
        const lines = content.split(/\r?\n/);
        for (let idx = 0; idx < lines.length; idx += 1) {
          const line = lines[idx];
          for (const rule of SECRET_RULES) {
            if (rule.pattern.test(line)) {
              findings.push({
                file: relative(root, full).replaceAll('\\', '/'),
                line: idx + 1,
                rule: rule.id,
                severity: rule.severity,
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

export function formatDoctorMarkdown(report) {
  const lines = [
    `# Workspace Diagnostics (${report.workspace.root})`,
    `- **Host**: ${report.host.platform} ${report.host.arch} · Node ${report.host.node} · Free RAM ${report.host.freeRamGb}/${report.host.totalRamGb} GB`,
    `- **Detected Manifests**: ${report.workspace.manifests.map((m) => m.file).join(', ') || 'None'}`,
    `- **Toolchains**: ${report.toolchains.filter((t) => t.available).map((t) => `${t.name} (${t.version})`).join(', ') || 'None'}`,
    `- **Active Local Dev Ports**: ${report.openPorts.map((p) => `${p.port} (${p.label})`).join(', ') || 'None'}`,
    `- **Secret Hygiene Scan**: ${report.secrets.count} finding(s) across ${report.secrets.scannedFiles} file(s)`,
  ];
  if (report.workspace.hygieneWarnings.length) {
    lines.push('\n## Hygiene Warnings');
    for (const w of report.workspace.hygieneWarnings) lines.push(`- ${w}`);
  }
  if (report.secrets.findings.length) {
    lines.push('\n## Potential Secret Leaks (Redacted)');
    for (const f of report.secrets.findings.slice(0, 25)) {
      lines.push(`- [${f.severity.toUpperCase()}] \`${f.file}:${f.line}\` — ${f.rule}`);
    }
  }
  return lines.join('\n');
}

export async function generateDoctorReport(cwd) {
  const [toolchains, workspace, openPorts, secrets, envDrift] = await Promise.all([
    probeToolchains(),
    inspectManifests(cwd),
    scanDevPorts(),
    scanWorkspaceSecrets(cwd),
    auditEnvDrift(cwd),
  ]);
  const report = {
    ok: true,
    checkedAt: new Date().toISOString(),
    host: {
      platform: process.platform,
      arch: process.arch,
      node: process.version,
      cpus: os.cpus().length,
      freeRamGb: Number((os.freemem() / 1024 ** 3).toFixed(2)),
      totalRamGb: Number((os.totalmem() / 1024 ** 3).toFixed(2)),
    },
    toolchains,
    workspace,
    envDrift,
    openPorts,
    secrets,
  };
  return { ...report, markdown: formatDoctorMarkdown(report) };
}
