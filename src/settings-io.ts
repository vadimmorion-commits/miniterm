// Moving the settings to another machine or copy: a JSON file with a fixed list of localStorage keys.
// Imported settings are only put aside and applied at the next start, BEFORE any module reads its own key: the running
// page would overwrite them on its next save, and reloading it would cut off the running agents.
// This module must stay the first import of main.ts and import nothing that reads settings.

const PENDING = 'miniterm.settings.pending.v1';
/** key -> what its value must look like. No tabs, window position or API keys: those belong to the machine. */
const KEYS: Record<string, 'object' | 'array' | 'lang'> = {
  'miniterm.ui.v1': 'object', 'miniterm.lang.v1': 'lang', 'miniterm.watch.v1': 'object', 'miniterm.decor.v1': 'object',
  'miniterm.phrases.v1': 'array', 'miniterm.pins.v1': 'object', 'miniterm.xp.v1': 'object', 'miniterm.stt.v1': 'object',
};

function fits(kind: 'object' | 'array' | 'lang', v: unknown): boolean {
  if (kind === 'lang') return v === 'ru' || v === 'uk' || v === 'en';
  if (kind === 'array') return Array.isArray(v);
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

export function exportSettings(): string {
  const data: Record<string, unknown> = {};
  for (const [k, kind] of Object.entries(KEYS)) {
    const raw = localStorage.getItem(k);
    if (raw === null) continue;
    try { const v = kind === 'lang' ? raw : JSON.parse(raw); if (fits(kind, v)) data[k] = v; } catch { /* a broken value is not carried over */ }
  }
  return JSON.stringify({ miniterm: 'settings', v: 1, data }, null, 2);
}

/** Puts the file's settings aside for the next start. Returns how many sections were taken; 0 = not a settings file. */
export function importSettings(text: string): number {
  let j: { miniterm?: string; data?: Record<string, unknown> };
  try { j = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { return 0; }
  if (j?.miniterm !== 'settings' || !j.data || typeof j.data !== 'object') return 0;
  const take: Record<string, string> = {};
  for (const [k, kind] of Object.entries(KEYS)) {
    const v = j.data[k];
    if (v !== undefined && fits(kind, v)) take[k] = kind === 'lang' ? (v as string) : JSON.stringify(v);
  }
  const n = Object.keys(take).length;
  if (n) localStorage.setItem(PENDING, JSON.stringify(take));
  return n;
}

function applyPending() {
  try {
    const raw = localStorage.getItem(PENDING);
    if (!raw) return;
    localStorage.removeItem(PENDING);
    for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, string>)) if (k in KEYS && typeof v === 'string') localStorage.setItem(k, v);
  } catch { /* keep the current settings */ }
}
applyPending();
