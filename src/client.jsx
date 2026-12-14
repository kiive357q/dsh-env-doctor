import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

const PLUGIN_ID = 'dsh-env-doctor';
const TAB_KIND = 'env-doctor';
export const inject = ['slots'];

function makeStore() {
  let open = false;
  const ls = new Set();
  return {
    getSnapshot: () => open,
    subscribe: (fn) => { ls.add(fn); return () => ls.delete(fn); },
    toggle: () => { open = !open; ls.forEach((fn) => fn()); },
    close: () => { open = false; ls.forEach((fn) => fn()); },
  };
}

function DoctorIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
  );
}

function DoctorPanel({ onClose }) {
  const [cwd, setCwd] = useState('');
  const [tab, setTab] = useState('overview');
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const runAudit = useCallback(async () => {
    setBusy(true);
    setNotice('');
    try {
      const qs = cwd.trim() ? `?cwd=${encodeURIComponent(cwd.trim())}` : '';
      const r = await fetch(`/env-doctor-api/report${qs}`).then((x) => x.json());
      setReport(r);
    } catch (e) {
      setNotice(`Audit failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }, [cwd]);

  useEffect(() => { runAudit(); }, [runAudit]);

  const copyMd = async () => {
    if (!report?.markdown) return;
    try {
      await navigator.clipboard.writeText(report.markdown);
      setNotice('Copied Markdown diagnostics report.');
    } catch {
      setNotice('Clipboard unavailable; copy from Markdown tab.');
    }
  };

  return (
    <div className="ed-panel">
      <div className="ed-head">
        <strong>Env Doctor</strong>
        <div className="ed-row">
          <button type="button" disabled={busy} onClick={runAudit}>{busy ? 'Scanning…' : 'Scan'}</button>
          <button type="button" onClick={copyMd}>Copy MD</button>
          {onClose && <button type="button" onClick={onClose}>×</button>}
        </div>
      </div>

      <div className="ed-row" style={{ marginBottom: 8 }}>
        <input className="ed-input" placeholder="Workspace path (blank = current cwd)" value={cwd} onChange={(e) => setCwd(e.target.value)} />
      </div>

      <div className="ed-tabs">
        <button type="button" aria-pressed={tab === 'overview'} onClick={() => setTab('overview')}>Overview</button>
        <button type="button" aria-pressed={tab === 'secrets'} onClick={() => setTab('secrets')}>Secrets ({report?.secrets?.count ?? 0})</button>
        <button type="button" aria-pressed={tab === 'md'} onClick={() => setTab('md')}>Markdown</button>
      </div>

      {report?.ok && tab === 'overview' && (
        <div className="ed-stack">
          <div className="ed-card">
            <small>HOST & MEMORY</small>
            <div>{report.host.platform} {report.host.arch} · Node {report.host.node} · Free RAM <b>{report.host.freeRamGb}/{report.host.totalRamGb} GB</b></div>
          </div>
          <div className="ed-card">
            <small>TOOLCHAINS</small>
            <div className="ed-pills">
              {report.toolchains.filter((t) => t.available).map((t) => (
                <span key={t.name} className="ed-pill ok" title={t.version}>{t.name}</span>
              ))}
            </div>
          </div>
          <div className="ed-card">
            <small>ACTIVE LOCALHOST DEV PORTS</small>
            <div className="ed-pills">
              {report.openPorts.length
                ? report.openPorts.map((p) => <span key={p.port} className="ed-pill">{p.port} · {p.label}</span>)
                : <span className="ed-muted">No common dev ports listening.</span>}
            </div>
          </div>
          <div className="ed-card">
            <small>PROJECT MANIFESTS & .ENV DRIFT</small>
            <div>{report.workspace.manifests.map((m) => m.file).join(', ') || 'None detected'}</div>
            {(report.workspace.hygieneWarnings || []).map((w, i) => <div key={i} className="ed-warn">⚠ {w}</div>)}
            {report.envDrift?.missingInEnv?.length > 0 && (
              <div className="ed-warn">⚠ Missing in .env (from {report.envDrift.exampleFile}): {report.envDrift.missingInEnv.join(', ')}</div>
            )}
            {report.envDrift?.undocumentedInExample?.length > 0 && (
              <div className="ed-muted">Undocumented .env keys: {report.envDrift.undocumentedInExample.join(', ')}</div>
            )}
          </div>
        </div>
      )}

      {report?.ok && tab === 'secrets' && (
        <div className="ed-stack">
          <div className="ed-muted">Scanned {report.secrets.scannedFiles} text files (raw secrets are never echoed).</div>
          {!report.secrets.count && <div className="ed-ok">No secret patterns detected.</div>}
          {(report.secrets.findings || []).map((f, i) => (
            <div key={i} className="ed-alert">
              <b>[{f.severity.toUpperCase()}] {f.rule}</b>
              <code>{f.file}:{f.line}</code>
            </div>
          ))}
        </div>
      )}

      {report?.ok && tab === 'md' && (
        <pre className="ed-pre">{report.markdown}</pre>
      )}

      {notice && <div className="ed-notice">{notice}</div>}
    </div>
  );
}

function ModalHost({ store }) {
  const open = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  if (!open) return null;
  return createPortal(
    <div className="ed-mask" onPointerDown={(e) => { if (e.target === e.currentTarget) store.close(); }}>
      <div className="ed-modal"><DoctorPanel onClose={store.close} /></div>
    </div>,
    document.body,
  );
}

function ToolbarBtn({ onOpen }) {
  return (
    <button type="button" className="ed-tbtn" title="Env Doctor" aria-label="Env Doctor" onClick={onOpen}>
      <DoctorIcon />
    </button>
  );
}

export function apply(ctx) {
  const store = makeStore();
  ctx.effect(() => {
    const style = document.createElement('style');
    style.dataset.plugin = PLUGIN_ID;
    style.textContent = __ED_CSS__;
    document.head.appendChild(style);
    return () => style.remove();
  }, 'env-doctor: styles');

  ctx.effect(() => {
    const tabs = ctx.get('sidebarRightTabs');
    if (!tabs || typeof tabs.register !== 'function') return () => {};
    return tabs.register({
      id: PLUGIN_ID,
      kind: TAB_KIND,
      priority: 'extension',
      title: () => 'Env Doctor',
      guide: [{ id: 'env-doctor', order: 18, title: () => 'Env Doctor', description: () => 'Runtime versions, dev ports, manifests & secret hygiene audit', icon: DoctorIcon }],
    });
  }, 'env-doctor: right tab');

  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
    { name: 'sidebar.right.pane.tab', key: PLUGIN_ID },
    () => <DoctorPanel />,
  )), 'env-doctor: tab body');

  ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register(
    { name: 'shell.overlay', id: 'env-doctor-modal', order: 40, inject: () => ({ store }) },
    ModalHost,
  )), 'env-doctor: modal');

  ctx.effect(() => ctx.slots.inject('conversation.input.right', () => ctx.slots.register(
    { name: 'conversation.input.right', id: 'env-doctor-trigger', order: 83, inject: () => ({ onOpen: store.toggle }) },
    ToolbarBtn,
  )), 'env-doctor: trigger');
}
