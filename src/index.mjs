import { auditEnvDrift, generateDoctorReport, probePort, scanWorkspaceSecrets } from './doctor.mjs';

export const name = 'env-doctor';
export const inject = ['webServer'];

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

export async function apply(ctx) {
  const defaultCwd = () => process.env.DSH_ENV_DOCTOR_CWD || process.cwd();

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/env-doctor-api',
    handler: async (req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1');
        const sub = url.pathname.slice('/env-doctor-api'.length) || '/';
        const target = url.searchParams.get('cwd') || defaultCwd();

        if (req.method === 'GET' && sub === '/report') {
          sendJson(res, 200, await generateDoctorReport(target));
          return;
        }
        if (req.method === 'GET' && sub === '/secrets') {
          sendJson(res, 200, { ok: true, ...(await scanWorkspaceSecrets(target)) });
          return;
        }
        if (req.method === 'GET' && sub === '/env-drift') {
          sendJson(res, 200, { ok: true, ...(await auditEnvDrift(target)) });
          return;
        }
        if (req.method === 'GET' && sub === '/ports') {
          const rawPorts = String(url.searchParams.get('ports') || '').split(',').map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n >= 1 && n <= 65535).slice(0, 20);
          const results = await Promise.all(rawPorts.map(async (port) => ({ port, open: await probePort(port) })));
          sendJson(res, 200, { ok: true, results });
          return;
        }
        sendJson(res, 404, { ok: false, error: `Unknown endpoint: ${sub}` });
      } catch (error) {
        sendJson(res, 400, { ok: false, error: String(error?.message ?? error) });
      }
    },
  }), 'env-doctor: http api');

  ctx.inject(['commands'], (cmdCtx) => {
    const commands = cmdCtx.commands;
    if (!commands || typeof commands.register !== 'function') return;

    cmdCtx.effect(() => commands.register({
      name: 'env-doctor',
      description: 'Audit workspace runtimes, manifests, localhost dev ports, and secret hygiene (zero tokens)',
      input: '[workspace-path]',
      handler: async (inv) => {
        const target = String(inv?.rawInput ?? '').trim() || defaultCwd();
        try {
          const report = await generateDoctorReport(target);
          return { kind: report.secrets.count > 0 ? 'error' : 'success', text: report.markdown };
        } catch (err) {
          return { kind: 'error', text: `Env Doctor failed: ${err.message}` };
        }
      },
    }), 'env-doctor: /env-doctor');

    cmdCtx.effect(() => commands.register({
      name: 'scan-secrets',
      description: 'Scan workspace text files for accidentally committed API keys or private keys (redacted output)',
      input: '[workspace-path]',
      handler: async (inv) => {
        const target = String(inv?.rawInput ?? '').trim() || defaultCwd();
        try {
          const res = await scanWorkspaceSecrets(target);
          if (!res.count) {
            return { kind: 'success', text: `Clean: 0 secret patterns found across ${res.scannedFiles} file(s).` };
          }
          const lines = res.findings.slice(0, 25).map((f) => `• [${f.severity.toUpperCase()}] ${f.file}:${f.line} (${f.rule})`);
          return { kind: 'error', text: `Found ${res.count} potential secret(s) across ${res.scannedFiles} file(s):\n${lines.join('\n')}` };
        } catch (err) {
          return { kind: 'error', text: `Secret scan failed: ${err.message}` };
        }
      },
    }), 'env-doctor: /scan-secrets');

    cmdCtx.effect(() => commands.register({
      name: 'check-port',
      description: 'Check if one or more localhost TCP ports are listening: /check-port 3000 4000 (zero tokens)',
      input: '<port> [port2 ...]',
      handler: async (inv) => {
        const ports = String(inv?.rawInput ?? '').trim().split(/[\s,]+/).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 65535).slice(0, 12);
        if (!ports.length) return { kind: 'error', text: 'Usage: /check-port <port> [port2 ...]' };
        const rows = await Promise.all(ports.map(async (p) => `• 127.0.0.1:${p} — ${(await probePort(p)) ? 'LISTENING' : 'closed'}`));
        return { kind: 'success', text: rows.join('\n') };
      },
    }), 'env-doctor: /check-port');
  });
}
