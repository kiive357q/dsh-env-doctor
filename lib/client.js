window.__ModuleLoader__.load({id:"dsh-env-doctor",factory:(require)=>{var module={exports:{}};var exports=module.exports;
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client.jsx
var client_exports = {};
__export(client_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_exports);
var import_react = __toESM(require("react"), 1);
var import_react_dom = require("react-dom");
var import_jsx_runtime = require("react/jsx-runtime");
var PLUGIN_ID = "dsh-env-doctor";
var TAB_KIND = "env-doctor";
var inject = ["slots"];
function makeStore() {
  let open = false;
  const ls = /* @__PURE__ */ new Set();
  return {
    getSnapshot: () => open,
    subscribe: (fn) => {
      ls.add(fn);
      return () => ls.delete(fn);
    },
    toggle: () => {
      open = !open;
      ls.forEach((fn) => fn());
    },
    close: () => {
      open = false;
      ls.forEach((fn) => fn());
    }
  };
}
function DoctorIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.9", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M22 12h-4l-3 9L9 3l-3 9H2" }) });
}
function DoctorPanel({ onClose }) {
  const [cwd, setCwd] = (0, import_react.useState)("");
  const [tab, setTab] = (0, import_react.useState)("overview");
  const [report, setReport] = (0, import_react.useState)(null);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [notice, setNotice] = (0, import_react.useState)("");
  const runAudit = (0, import_react.useCallback)(async () => {
    setBusy(true);
    setNotice("");
    try {
      const qs = cwd.trim() ? `?cwd=${encodeURIComponent(cwd.trim())}` : "";
      const r = await fetch(`/env-doctor-api/report${qs}`).then((x) => x.json());
      setReport(r);
    } catch (e) {
      setNotice(`Audit failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }, [cwd]);
  (0, import_react.useEffect)(() => {
    runAudit();
  }, [runAudit]);
  const copyMd = async () => {
    if (!report?.markdown) return;
    try {
      await navigator.clipboard.writeText(report.markdown);
      setNotice("Copied Markdown diagnostics report.");
    } catch {
      setNotice("Clipboard unavailable; copy from Markdown tab.");
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-panel", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Env Doctor" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", disabled: busy, onClick: runAudit, children: busy ? "Scanning\u2026" : "Scan" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", onClick: copyMd, children: "Copy MD" }),
        onClose && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", onClick: onClose, children: "\xD7" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "ed-row", style: { marginBottom: 8 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { className: "ed-input", placeholder: "Workspace path (blank = current cwd)", value: cwd, onChange: (e) => setCwd(e.target.value) }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-tabs", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", "aria-pressed": tab === "overview", onClick: () => setTab("overview"), children: "Overview" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", "aria-pressed": tab === "secrets", onClick: () => setTab("secrets"), children: [
        "Secrets (",
        report?.secrets?.count ?? 0,
        ")"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", "aria-pressed": tab === "md", onClick: () => setTab("md"), children: "Markdown" })
    ] }),
    report?.ok && tab === "overview" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-stack", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-card", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "HOST & MEMORY" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          report.host.platform,
          " ",
          report.host.arch,
          " \xB7 Node ",
          report.host.node,
          " \xB7 Free RAM ",
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", { children: [
            report.host.freeRamGb,
            "/",
            report.host.totalRamGb,
            " GB"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-card", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "TOOLCHAINS" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "ed-pills", children: report.toolchains.filter((t) => t.available).map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "ed-pill ok", title: t.version, children: t.name }, t.name)) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-card", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "ACTIVE LOCALHOST DEV PORTS" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "ed-pills", children: report.openPorts.length ? report.openPorts.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "ed-pill", children: [
          p.port,
          " \xB7 ",
          p.label
        ] }, p.port)) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "ed-muted", children: "No common dev ports listening." }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-card", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "PROJECT MANIFESTS & .ENV DRIFT" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: report.workspace.manifests.map((m) => m.file).join(", ") || "None detected" }),
        (report.workspace.hygieneWarnings || []).map((w, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-warn", children: [
          "\u26A0 ",
          w
        ] }, i)),
        report.envDrift?.missingInEnv?.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-warn", children: [
          "\u26A0 Missing in .env (from ",
          report.envDrift.exampleFile,
          "): ",
          report.envDrift.missingInEnv.join(", ")
        ] }),
        report.envDrift?.undocumentedInExample?.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-muted", children: [
          "Undocumented .env keys: ",
          report.envDrift.undocumentedInExample.join(", ")
        ] })
      ] })
    ] }),
    report?.ok && tab === "secrets" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-stack", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-muted", children: [
        "Scanned ",
        report.secrets.scannedFiles,
        " text files (raw secrets are never echoed)."
      ] }),
      !report.secrets.count && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "ed-ok", children: "No secret patterns detected." }),
      (report.secrets.findings || []).map((f, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "ed-alert", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", { children: [
          "[",
          f.severity.toUpperCase(),
          "] ",
          f.rule
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", { children: [
          f.file,
          ":",
          f.line
        ] })
      ] }, i))
    ] }),
    report?.ok && tab === "md" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { className: "ed-pre", children: report.markdown }),
    notice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "ed-notice", children: notice })
  ] });
}
function ModalHost({ store }) {
  const open = (0, import_react.useSyncExternalStore)(store.subscribe, store.getSnapshot, store.getSnapshot);
  if (!open) return null;
  return (0, import_react_dom.createPortal)(
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "ed-mask", onPointerDown: (e) => {
      if (e.target === e.currentTarget) store.close();
    }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "ed-modal", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DoctorPanel, { onClose: store.close }) }) }),
    document.body
  );
}
function ToolbarBtn({ onOpen }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "ed-tbtn", title: "Env Doctor", "aria-label": "Env Doctor", onClick: onOpen, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DoctorIcon, {}) });
}
function apply(ctx) {
  const store = makeStore();
  ctx.effect(() => {
    const style = document.createElement("style");
    style.dataset.plugin = PLUGIN_ID;
    style.textContent = '.ed-panel { padding:12px; color:#e6edf8; font:12px/1.5 system-ui,-apple-system,sans-serif; }\n.ed-head { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px; }\n.ed-row { display:flex; align-items:center; gap:6px; }\n.ed-input { flex:1; background:#0e1524; color:#e6edf8; border:1px solid #ffffff28; border-radius:6px; padding:5px 8px; font:inherit; }\n.ed-panel button { padding:4px 9px; border-radius:6px; border:1px solid #ffffff24; background:#192338; color:#e6edf8; cursor:pointer; font-size:11px; }\n.ed-tabs { display:flex; gap:6px; margin-bottom:10px; }\n.ed-tabs button[aria-pressed="true"] { background:#60a5fa26; border-color:#60a5fa; color:#bfdbfe; }\n.ed-stack { display:flex; flex-direction:column; gap:8px; max-height:360px; overflow-y:auto; }\n.ed-card { padding:8px 10px; border:1px solid #ffffff1a; border-radius:8px; background:#121928; }\n.ed-card small { display:block; color:#93a6c8; font-size:10px; margin-bottom:4px; }\n.ed-pills { display:flex; flex-wrap:wrap; gap:5px; }\n.ed-pill { padding:2px 8px; border-radius:99px; font-size:11px; border:1px solid #ffffff22; background:#172235; }\n.ed-pill.ok { border-color:#34d39955; color:#86efac; }\n.ed-warn { margin-top:4px; color:#fbbf24; font-size:11px; }\n.ed-ok { padding:8px; border-radius:6px; background:#122b22; color:#86efac; }\n.ed-alert { padding:7px 9px; border-radius:6px; border:1px solid #f8717155; background:#31141c; display:flex; flex-direction:column; gap:2px; }\n.ed-alert code { color:#fecaca; font-size:11px; }\n.ed-pre { background:#0a0f1a; border:1px solid #ffffff1f; border-radius:6px; padding:8px; margin:0; white-space:pre-wrap; max-height:300px; overflow:auto; font-size:11px; }\n.ed-muted { color:#93a6c8; font-size:11px; }\n.ed-notice { margin-top:8px; padding:6px 8px; border-radius:6px; background:#1c2940; color:#93c5fd; font-size:11px; }\n.ed-mask { position:fixed; inset:0; z-index:9998; background:#00000070; display:grid; place-items:center; padding:16px; }\n.ed-modal { width:min(580px,100%); background:#0f1624; border:1px solid #2b3a59; border-radius:12px; box-shadow:0 16px 48px #000a; }\n.ed-tbtn { width:28px; height:28px; display:inline-grid; place-items:center; border:0; border-radius:6px; background:transparent; color:inherit; cursor:pointer; }\n.ed-tbtn:hover { background:#ffffff14; }\n';
    document.head.appendChild(style);
    return () => style.remove();
  }, "env-doctor: styles");
  ctx.effect(() => {
    const tabs = ctx.get("sidebarRightTabs");
    if (!tabs || typeof tabs.register !== "function") return () => {
    };
    return tabs.register({
      id: PLUGIN_ID,
      kind: TAB_KIND,
      priority: "extension",
      title: () => "Env Doctor",
      guide: [{ id: "env-doctor", order: 18, title: () => "Env Doctor", description: () => "Runtime versions, dev ports, manifests & secret hygiene audit", icon: DoctorIcon }]
    });
  }, "env-doctor: right tab");
  ctx.effect(() => ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register(
    { name: "sidebar.right.pane.tab", key: PLUGIN_ID },
    () => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DoctorPanel, {})
  )), "env-doctor: tab body");
  ctx.effect(() => ctx.slots.inject("shell.overlay", () => ctx.slots.register(
    { name: "shell.overlay", id: "env-doctor-modal", order: 40, inject: () => ({ store }) },
    ModalHost
  )), "env-doctor: modal");
  ctx.effect(() => ctx.slots.inject("conversation.input.right", () => ctx.slots.register(
    { name: "conversation.input.right", id: "env-doctor-trigger", order: 83, inject: () => ({ onOpen: store.toggle }) },
    ToolbarBtn
  )), "env-doctor: trigger");
}
return module.exports;}});
//# sourceMappingURL=client.js.map
