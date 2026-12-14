import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { auditEnvDrift, generateDoctorReport, inspectManifests, probePort, scanWorkspaceSecrets } from '../src/doctor.mjs';
import { apply } from '../src/index.mjs';

test('doctor inspects manifests, .env drift, flags hygiene warnings, detects secrets without echoing raw values, and probes live ports', async () => {
  await mkdir('.cache', { recursive: true });
  const ws = await mkdtemp(resolve('.cache/env-doc-'));
  await writeFile(join(ws, 'package.json'), JSON.stringify({ name: 'sample-app', version: '1.0.0', scripts: { test: 'node --test' } }), 'utf8');
  await writeFile(join(ws, '.gitignore'), 'dist/\n', 'utf8');
  await writeFile(join(ws, '.env'), 'PORT=3000\nEXTRA_KEY=secret\n', 'utf8');
  await writeFile(join(ws, '.env.example'), 'PORT=3000\nDATABASE_URL=\n', 'utf8');
  const fakeAws = 'AKIA' + '1234567890ABCDEF';
  await writeFile(join(ws, 'leak.txt'), `AWS_KEY=${fakeAws}\n-----BEGIN RSA PRIVATE KEY-----\n`, 'utf8');

  const drift = await auditEnvDrift(ws);
  assert.deepEqual(drift.missingInEnv, ['DATABASE_URL']);
  assert.deepEqual(drift.undocumentedInExample, ['EXTRA_KEY']);
  assert.equal(JSON.stringify(drift).includes('secret'), false, 'Env drift audit must never echo values');

  const manifestInfo = await inspectManifests(ws);
  assert.equal(manifestInfo.manifests.some((m) => m.file === 'package.json'), true);
  assert.ok(manifestInfo.hygieneWarnings.length >= 2);

  const secrets = await scanWorkspaceSecrets(ws);
  assert.equal(secrets.count, 2);
  const serialized = JSON.stringify(secrets);
  assert.equal(serialized.includes(fakeAws), false, 'Raw secret must never be echoed');

  // Probe an ephemeral live TCP port
  const srv = net.createServer();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const openPort = srv.address().port;
  try {
    assert.equal(await probePort(openPort), true);
  } finally {
    srv.close();
  }

  const report = await generateDoctorReport(ws);
  assert.equal(report.ok, true);
  assert.ok(report.markdown.includes('# Workspace Diagnostics'));
});

test('host plugin serves /env-doctor-api and registers /env-doctor & /scan-secrets commands', async () => {
  await mkdir('.cache', { recursive: true });
  const ws = await mkdtemp(resolve('.cache/env-host-'));
  await writeFile(join(ws, 'clean.js'), 'export const ok = true;\n', 'utf8');

  const prev = process.env.DSH_ENV_DOCTOR_CWD;
  process.env.DSH_ENV_DOCTOR_CWD = ws;
  try {
    let route;
    const cmds = new Map();
    const ctx = {
      webServer: { register: (r) => { route = r; return () => {}; } },
      effect: (fn) => fn(),
      inject: (_deps, fn) => fn({
        commands: { register: (c) => { cmds.set(c.name, c); return () => {}; } },
        effect: (f) => f(),
      }),
    };
    await apply(ctx);

    const secOut = await cmds.get('scan-secrets').handler({ rawInput: '' });
    assert.equal(secOut.kind, 'success');
    assert.ok(secOut.text.includes('0 secret patterns'));

    const docOut = await cmds.get('env-doctor').handler({ rawInput: '' });
    assert.equal(docOut.kind, 'success');
    assert.ok(docOut.text.includes('Workspace Diagnostics'));

    let status, body;
    await route.handler(
      { method: 'GET', url: '/env-doctor-api/secrets' },
      { writeHead: (c) => { status = c; }, end: (v) => { body = JSON.parse(v); } },
    );
    assert.equal(status, 200);
    assert.equal(body.count, 0);
  } finally {
    if (prev === undefined) delete process.env.DSH_ENV_DOCTOR_CWD;
    else process.env.DSH_ENV_DOCTOR_CWD = prev;
  }
});
