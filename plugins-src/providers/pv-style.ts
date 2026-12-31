export const PV_CSS = `
/* ---- layout: container queries, so the same DOM fits the 540 px side panel and the full window ---- */
.pv-root { container-type:inline-size; container-name:pv; --pv-control-h:32px; --pv-icon-btn:28px; box-sizing:border-box; min-width:0; font-size:var(--text-sm); line-height:1.4; color:var(--text-primary); overflow-x:hidden; }
.pv-root *, .pv-root *::before, .pv-root *::after { box-sizing:border-box; }
.pv-root :is(button, input, select, summary):focus-visible { outline:2px solid var(--border-focus, var(--accent)); outline-offset:2px; }
.pv-shell { display:flex; flex-direction:column; gap:12px; padding:12px; min-width:0; }
@container pv (min-width: 900px) { .pv-shell { gap:16px; padding:18px 20px; } }

/* ---- shared controls (also restyles the plugin's older .pbtn / .pin / .chip) ---- */
.pv-btn, .pv-root .pbtn { display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:var(--pv-control-h); padding:0 10px; border-radius:var(--r-sm); border:1px solid var(--border-default); background:var(--bg-elevated); color:var(--text-primary); font-family:inherit; font-size:var(--text-xs); font-weight:500; white-space:nowrap; cursor:pointer; }
.pv-btn:hover:not(:disabled), .pv-root .pbtn:hover:not(:disabled) { background:var(--bg-hover); border-color:var(--border-focus, var(--accent)); }
.pv-btn:disabled, .pv-root .pbtn:disabled { opacity:.48; cursor:not-allowed; }
.pv-root .pbtn.pv-btn-primary { background:var(--accent); border-color:var(--accent); color:var(--accent-fg, #09111e); font-weight:600; }
.pv-root .pbtn.pv-btn-primary:hover:not(:disabled) { background:var(--accent-hover, var(--accent)); filter:brightness(1.08); }
.pv-danger { color:var(--danger) !important; border-color:var(--danger) !important; }
.pv-btn-icon { display:inline-flex; align-items:center; justify-content:center; width:var(--pv-icon-btn); height:var(--pv-icon-btn); min-width:var(--pv-icon-btn); padding:0; border-radius:var(--r-sm); border:1px solid transparent; background:transparent; color:var(--text-secondary); cursor:pointer; flex:none; }
.pv-btn-icon-bordered { width:var(--pv-control-h); height:var(--pv-control-h); min-width:var(--pv-control-h); border-color:var(--border-default); background:var(--bg-elevated); color:var(--text-primary); }
.pv-btn-icon:hover:not(:disabled) { background:var(--bg-hover); border-color:var(--border-default); color:var(--text-primary); }
.pv-btn-icon:disabled { opacity:.4; cursor:not-allowed; }
.pv-ico { display:inline-flex; align-items:center; justify-content:center; line-height:0; }
.pv-ico svg { width:15px; height:15px; display:block; flex:none; }
.pv-root .pin { min-height:var(--pv-control-h); padding:0 10px; border-radius:var(--r-sm); border:1px solid var(--border-default); background:var(--bg-app); color:var(--text-primary); font-family:inherit; font-size:var(--text-xs); min-width:0; }
.pv-root .pin:hover:not(:disabled) { border-color:var(--border-focus, var(--accent)); }
.pv-root select.pin { width:100%; }
.pv-mono, .pv-root code { font-family:var(--font-mono); }
.ifield, .pv-field { display:flex; flex-direction:column; gap:4px; min-width:0; }
.pv-field-label, .ifield > span { font-size:var(--text-xs); font-weight:500; color:var(--text-secondary); line-height:1.3; }
.ifield input:not([type=checkbox]), .ifield select, .pv-field input:not([type=checkbox]), .pv-field select { width:100%; min-width:0; }
.icb, .pv-check { display:flex; flex-direction:row; align-items:center; gap:7px; font-size:var(--text-xs); color:var(--text-secondary); cursor:pointer; min-width:0; }
.icb input { flex:none; width:14px; height:14px; margin:0; accent-color:var(--accent); }
.pv-keyscb { display:flex; flex-direction:column; gap:6px; }
.pv-meta-line, .pv-provider-meta { display:flex; flex-wrap:wrap; align-items:center; gap:2px 6px; font-size:var(--text-xs); color:var(--text-muted); min-width:0; }
.pv-meta-sep { color:var(--border-default); }
.pv-dot { display:inline-block; width:7px; height:7px; border-radius:50%; background:var(--text-muted); flex:none; }
.pv-dot.is-ok { background:var(--success); } .pv-dot.is-error { background:var(--danger); } .pv-dot.is-warn { background:var(--warning); }
.pv-ok { color:var(--success); } .pv-bad { color:var(--danger); } .pv-plan, .pv-limit { color:var(--warning); }
.pv-path, .pv-net, .pv-other { color:var(--danger); }
.pv-warn { display:flex; flex-direction:column; gap:6px; color:var(--warning); font-size:var(--text-sm); }
.pv-hint { font-size:var(--text-xs); color:var(--text-secondary); }

/* ---- top bar and sections ---- */
.pv-topbar { display:flex; flex-direction:column; gap:8px; }
.pv-topbar-main { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; }
.pv-title-wrap { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 10px; min-width:0; }
.pv-title { margin:0; font-size:15px; font-weight:600; } .pv-subtitle { font-size:var(--text-xs); color:var(--text-muted); }
.pv-topbar-actions { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.pv-filter-row { display:flex; gap:8px; min-width:0; flex-wrap:wrap; } .pv-filter-select { flex:1 1 200px; min-width:0; width:auto !important; }
.pv-menu { display:flex; flex-direction:row; flex-wrap:wrap; align-items:center; gap:6px; padding:8px; border:1px solid var(--border-default); border-radius:var(--r-md); background:var(--bg-surface); box-shadow:var(--shadow-popover, 0 8px 24px rgba(0,0,0,.3)); }
.pv-section { display:flex; flex-direction:column; gap:8px; min-width:0; }
.pv-section-head { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:6px 12px; }
.pv-section-title { margin:0; font-size:var(--text-xs); font-weight:600; text-transform:uppercase; letter-spacing:.04em; color:var(--text-muted); }
.pv-section-meta { font-size:var(--text-xs); color:var(--text-muted); }
.pv-pool { display:inline-flex; align-items:center; gap:5px; color:var(--warning); }
.pv-pool svg { width:13px; height:13px; }
.pv-meta-line .pv-mono { color:var(--accent); }
.pv-help > summary { color:var(--accent); }
.pv-adv > summary, .pv-agent-details > summary { list-style:none; cursor:pointer; }
.pv-adv > summary::-webkit-details-marker, .pv-agent-details > summary::-webkit-details-marker { display:none; }
.pv-adv > summary::before, .pv-agent-details > summary::before { content:'›'; display:inline-block; width:12px; }
.pv-adv[open] > summary::before, .pv-agent-details[open] > summary::before { transform:rotate(90deg); }
.pv-list { display:flex; flex-direction:column; gap:8px; }
.pv-adv { display:flex; flex-direction:column; gap:6px; } .pv-adv > summary { cursor:pointer; color:var(--text-muted); font-size:var(--text-xs); }
.pv-adv[open] { gap:8px; } .pv-adv > :not(summary) { margin-top:4px; }

/* ---- "+ Agent" form ---- */
.pv-form { border:1px solid var(--border-default); border-radius:var(--r-md); background:var(--bg-surface); padding:12px; display:flex; flex-direction:column; gap:12px; }
.pv-form-steps { display:grid; grid-template-columns:minmax(0,1fr); gap:10px; }
@container pv (min-width: 900px) { .pv-form-steps { grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; } }
.pv-step-num { display:inline-flex; align-items:center; justify-content:center; width:18px; height:18px; margin-right:6px; border-radius:var(--r-sm); background:var(--accent-soft); color:var(--accent); font-size:11px; font-weight:700; }
.pv-summary { padding:8px 10px; border-radius:var(--r-sm); border:1px solid var(--border-subtle); background:var(--bg-app); font-size:var(--text-xs); color:var(--text-secondary); overflow-wrap:anywhere; }
.pv-form-actions { display:flex; flex-wrap:wrap; gap:8px; }

/* ---- agent card ---- */
.pv-agent-card { border:1px solid var(--border-subtle); border-radius:var(--r-md); background:var(--bg-surface); overflow:hidden; }
.pv-agent-main { display:flex; flex-direction:column; gap:8px; padding:10px 12px; }
@container pv (min-width: 500px) { .pv-agent-main { flex-direction:row; align-items:center; justify-content:space-between; gap:12px; } }
.pv-agent-info { display:flex; flex-direction:column; gap:3px; min-width:0; }
.pv-agent-name { font-size:var(--text-sm); font-weight:600; overflow-wrap:anywhere; }
.pv-agent-cmd { font-family:var(--font-mono); font-size:11px; color:var(--text-muted); overflow-wrap:anywhere; }
.pv-agent-actions { display:flex; align-items:center; gap:6px; flex:none; }
.pv-agent-details { border-top:1px solid var(--border-subtle); background:var(--bg-app); padding:8px 12px; margin:0; }
.pv-agent-settings { display:grid; grid-template-columns:minmax(0,1fr); gap:12px; }
.pv-agent-settings > .pbtn { grid-column:1 / -1; justify-self:start; }
.pv-agent-group { display:flex; flex-direction:column; gap:10px; padding:10px 12px; border:1px solid var(--border-subtle); border-radius:var(--r-sm); background:var(--bg-surface); min-width:0; }
.pv-group-title { margin:0; font-size:11px; font-weight:600; text-transform:uppercase; letter-spacing:.05em; color:var(--text-muted); }
.pv-group-fields { display:grid; grid-template-columns:minmax(0,1fr); gap:10px; min-width:0; }
@container pv (min-width: 900px) { .pv-agent-settings { grid-template-columns:repeat(2,minmax(0,1fr)); } .pv-group-fields { grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px 12px; } }

/* ---- provider card with tabs ---- */
.pv-provider { border:1px solid var(--border-subtle); border-radius:var(--r-md); background:var(--bg-surface); overflow:hidden; }
.pv-provider-head { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:4px 10px; width:100%; padding:10px 12px; border:0; background:transparent; color:inherit; font-family:inherit; text-align:left; cursor:pointer; }
.pv-provider-head:hover { background:var(--bg-hover); }
.pv-provider-summary { display:flex; flex-direction:column; gap:3px; min-width:0; }
.pv-provider-name { font-size:var(--text-sm); font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.pv-provider-status { display:inline-flex; align-items:center; gap:5px; white-space:nowrap; } .pv-provider-status.is-ok { color:var(--success); } .pv-provider-status.is-error { color:var(--danger); } .pv-provider-status.is-warn { color:var(--warning); }
.pv-provider-model { font-family:var(--font-mono); font-size:11px; color:var(--text-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:100%; }
.pv-chev { color:var(--text-muted); }
@container pv (min-width: 900px) { .pv-provider-summary { flex-direction:row; align-items:center; gap:10px; } .pv-provider-meta { flex-wrap:nowrap; overflow:hidden; } }
.pv-tabs { display:flex; gap:4px; padding:0 12px; border-top:1px solid var(--border-subtle); border-bottom:1px solid var(--border-subtle); background:var(--bg-app); overflow-x:auto; }
.pv-tab { display:inline-flex; align-items:center; gap:6px; min-height:36px; padding:0 10px; border:0; border-bottom:2px solid transparent; background:transparent; color:var(--text-muted); font-family:inherit; font-size:var(--text-xs); font-weight:500; cursor:pointer; white-space:nowrap; }
.pv-tab:hover { color:var(--text-primary); } .pv-tab.is-active { color:var(--text-primary); border-bottom-color:var(--accent); font-weight:600; }
.pv-tab-panel { padding:12px; display:flex; flex-direction:column; gap:10px; min-width:0; }
.pv-api { display:grid; grid-template-columns:minmax(0,1fr); gap:10px; }
@container pv (min-width: 900px) { .pv-api { grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px 12px; } }
.pv-api > .pv-field-label, .pv-api > button, .pv-api > .pbtn { grid-column:1 / -1; justify-self:start; }

/* ---- keys ---- */
.pv-keys { display:flex; flex-direction:column; gap:8px; }
.pv-key { border:1px solid var(--border-subtle); border-radius:var(--r-sm); background:var(--bg-app); padding:8px 10px; display:flex; flex-direction:column; gap:6px; }
.pv-keyline { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.pv-keyline .pin { flex:1 1 120px; min-width:120px; }
.pv-key-ctl { display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-left:auto; }
.pv-key .pv-label { flex:0 1 200px; }
.pv-root .pbtn.pv-danger-text { color:var(--danger); border-color:var(--border-default); }
.pv-root .pbtn.pv-danger-text:hover:not(:disabled) { background:var(--danger-soft); border-color:var(--danger); }
.pv-add-key { display:grid; grid-template-columns:minmax(0,1fr); gap:8px; align-items:end; }
@container pv (min-width: 700px) { .pv-add-key { grid-template-columns:minmax(120px,1fr) minmax(0,2fr) auto; } }
.pv-model-search-row { display:flex; gap:8px; min-width:0; } .pv-model-search-row .pv-search { flex:1 1 auto; min-width:140px; width:auto; }
.pv-legend { display:flex; flex-wrap:wrap; gap:4px 14px; font-size:11px; color:var(--text-muted); }
.pv-legend-item { display:inline-flex; align-items:center; gap:5px; } .pv-legend-item svg { width:13px; height:13px; }
.pv-legend-item.is-rotate { color:var(--accent); } .pv-legend-item.is-primary { color:var(--warning); } .pv-legend-item.is-fallback { color:var(--text-secondary); }
.pv-agent-foot { grid-column:1 / -1; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; }
@container pv (min-width: 900px) { .pv-model-actions { opacity:0; } .pv-model-row:hover .pv-model-actions, .pv-model-row:focus-within .pv-model-actions { opacity:1; } }
.pv-label { flex:1 1 140px; }
.pv-field .pv-label { flex:none; }

/* ---- models ---- */
.pv-models { display:flex; flex-direction:column; gap:8px; }
.pv-search { width:100%; }
.pv-model-filters { display:flex; flex-wrap:wrap; gap:8px 14px; }
.pv-model-list { border:1px solid var(--border-subtle); border-radius:var(--r-sm); background:var(--bg-app); max-height:44vh; overflow:auto; }
.pv-model-row { display:grid; grid-template-columns:28px minmax(0,1fr) 22px auto; align-items:center; gap:8px; padding:6px 8px; border-bottom:1px solid var(--border-subtle); }
.pv-model-row:last-child { border-bottom:0; } .pv-model-row:hover { background:var(--bg-hover); } .pv-model-row.is-error { background:var(--danger-soft); }
.pv-role-btn { display:inline-flex; align-items:center; justify-content:center; width:28px; height:28px; border:1px solid transparent; border-radius:var(--r-sm); background:transparent; cursor:pointer; padding:0; }
.pv-role-btn:hover { background:var(--bg-hover); border-color:var(--border-default); }
.pv-role-btn svg { width:16px; height:16px; display:block; }
.pv-role-btn.is-off { color:var(--text-muted); } .pv-role-btn.is-rotate { color:var(--accent); } .pv-role-btn.is-primary { color:var(--warning); } .pv-role-btn.is-fallback { color:var(--text-secondary); }
.pv-model-main { display:flex; flex-direction:column; gap:3px; min-width:0; }
.pv-model-id { font-family:var(--font-mono); font-size:var(--text-xs); overflow-wrap:break-word; word-break:normal; min-width:0; }
.pv-model-chips { display:flex; flex-wrap:wrap; gap:4px; }
.pv-status-icon { display:inline-flex; align-items:center; justify-content:center; width:20px; height:20px; color:var(--text-muted); }
.pv-status-icon svg { width:15px; height:15px; } .pv-status-icon.is-ok { color:var(--success); } .pv-status-icon.is-warn { color:var(--warning); } .pv-status-icon.is-error { color:var(--danger); }
.pv-model-actions { display:inline-flex; gap:2px; }
.pv-t-ok { color:var(--success); } .pv-t-paid, .pv-t-busy { color:var(--warning); } .pv-t-gone, .pv-t-denied, .pv-t-other { color:var(--danger); }
.pv-diff { font-size:var(--text-xs); } .pv-add { color:var(--success); } .pv-del { color:var(--danger); }
.pv-add-row { display:flex; flex-direction:column; gap:6px; }
`;
