// Quick links (pinned folders) strip: Downloads / Desktop / user-chosen folders; what does not fit hides behind the "..." menu.
import { invoke } from '@tauri-apps/api/core';
import { t } from './i18n';
import { ic } from './icons';

type CtxItem = { label: string; hint?: string; off?: boolean; run: () => void };
type Pin = { name: string; path: string };
const KEY = 'miniterm.pins.v1';
const MAX_RECENT = 10;

export let pins: Pin[] = [];
let seeded = false;
try { const j = JSON.parse(localStorage.getItem(KEY) || 'null') as { pins?: Pin[] } | null; if (j && Array.isArray(j.pins)) { pins = j.pins.filter(p => p && p.path); seeded = true; } } catch { /* ignore */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ pins })); } catch { /* ignore */ } };

const recent: string[] = []; // this run only, not saved
export function pushRecent(p: string) {
  if (!p) return;
  const i = recent.findIndex(x => x.toLowerCase() === p.toLowerCase());
  if (i >= 0) recent.splice(i, 1);
  recent.unshift(p);
  recent.length = Math.min(recent.length, MAX_RECENT);
}

const base = (p: string) => { const s = p.replace(/[\\/]+$/, ''); return s.slice(Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/')) + 1) || p; };
const same = (a: string, b: string) => a.replace(/[\\/]+$/, '').toLowerCase() === b.replace(/[\\/]+$/, '').toLowerCase();

const bars = new Set<{ refresh: () => void }>();
const refreshAll = () => { for (const b of bars) b.refresh(); };

/** The system folders (found again each time, so they follow the real Windows locations). */
async function systemPins(): Promise<Pin[]> {
  try {
    const k = await invoke<{ id: string; path: string }[]>('known_dirs');
    const names: Record<string, string> = { downloads: t('Загрузки'), desktop: t('Рабочий стол'), documents: t('Документы') };
    return k.filter(x => names[x.id]).map(x => ({ name: names[x.id], path: x.path }));
  } catch { return []; }
}
async function seed() {
  if (seeded) return;
  seeded = true;
  pins = await systemPins();
  save(); refreshAll();
}
/** Bring back the system folders that were removed (own pins stay untouched). Returns how many were added. */
async function restoreSystem(): Promise<number> {
  const sys = (await systemPins()).filter(x => !pins.some(p => same(p.path, x.path)));
  pins = [...sys, ...pins];
  save(); refreshAll();
  return sys.length;
}

export function togglePin(path: string) {
  const i = pins.findIndex(p => same(p.path, path));
  if (i >= 0) pins.splice(i, 1); else pins.push({ name: base(path), path });
  save(); refreshAll();
}

export function createQuickBar(o: { cur: () => string; go: (p: string) => void; menu: (x: number, y: number, items: CtxItem[]) => void; other?: (p: string) => void }) {
  const el = document.createElement('div'); el.className = 'qbar';
  const chips = document.createElement('div'); chips.className = 'qchips';
  const star = document.createElement('button'); star.className = 'ib sm qstar';
  const more = document.createElement('button'); more.className = 'ib sm'; more.title = t('Остальные и недавние папки'); more.innerHTML = ic('more', 14);
  el.append(chips, star, more);
  let hidden: Pin[] = [];
  let away = new Set<string>(); // on a disk that is not connected: hidden, comes back with the disk

  function fit() {
    const kids = Array.from(chips.children) as HTMLElement[];
    for (const c of kids) c.style.display = '';
    const avail = chips.clientWidth;
    let used = 0; hidden = [];
    kids.forEach((c, i) => {
      if (away.has(pins[i].path)) { c.style.display = 'none'; return; }
      const w = c.offsetWidth + 4;
      if (used + w <= avail) used += w; else { c.style.display = 'none'; hidden.push(pins[i]); }
    });
  }

  function refresh() {
    const cur = o.cur();
    const pinned = pins.some(p => same(p.path, cur));
    star.innerHTML = ic('star', 14); star.classList.toggle('on', pinned);
    star.title = pinned ? t('Открепить текущую папку') : t('Закрепить текущую папку');
    chips.replaceChildren(...pins.map((p, i) => {
      const c = document.createElement('button'); c.className = 'qchip' + (same(p.path, cur) ? ' on' : '');
      c.dataset.path = p.path; delayedHint(c, p.name + '\n' + p.path);
      c.innerHTML = ic('folder', 12); const l = document.createElement('span'); l.textContent = p.name; c.append(l);
      c.onclick = () => o.go(p.path);
      c.oncontextmenu = ev => {
        ev.preventDefault();
        o.menu(ev.clientX, ev.clientY, [
          ...(o.other ? [{ label: t('Открыть в другой панели'), run: () => o.other!(p.path) }] : []),
          { label: t('Переименовать'), run: () => renameChip(c, i) },
          { label: t('Влево'), off: i === 0, run: () => { pins.splice(i - 1, 0, pins.splice(i, 1)[0]); save(); refreshAll(); } },
          { label: t('Вправо'), off: i === pins.length - 1, run: () => { pins.splice(i + 1, 0, pins.splice(i, 1)[0]); save(); refreshAll(); } },
          { label: t('Убрать'), run: () => { pins.splice(i, 1); save(); refreshAll(); } },
        ]);
      };
      return c;
    }));
    fit();
    // a deleted folder (its disk is there) is removed at once; a folder on a disconnected disk is only hidden
    void Promise.all(pins.map(async p => {
      if (await invoke<string>('fs_stat', { path: p.path }).catch(() => 'none') === 'dir') return [p.path, 'ok'] as const;
      const m = /^([A-Za-z]:)[\\/]/.exec(p.path);
      if (m && await invoke<string>('fs_stat', { path: m[1] + '\\' }).catch(() => 'none') === 'dir') return [p.path, 'deleted'] as const;
      return [p.path, 'away'] as const;
    })).then(r => {
      const del = new Set(r.filter(x => x[1] === 'deleted').map(x => x[0]));
      const aw = new Set(r.filter(x => x[1] === 'away').map(x => x[0]));
      if (del.size) { pins = pins.filter(p => !del.has(p.path)); save(); refreshAll(); return; }
      if (aw.size !== away.size || [...aw].some(x => !away.has(x))) { away = aw; fit(); }
    });
  }

  function renameChip(c: HTMLElement, i: number) {
    const l = c.querySelector('span'); if (!l) return;
    c.style.display = ''; c.style.maxWidth = '200px';
    const inp = document.createElement('input'); inp.className = 'qren'; inp.value = pins[i].name;
    l.replaceWith(inp); inp.focus(); inp.select();
    let done = false;
    const fin = (ok: boolean) => { if (done) return; done = true; const v = inp.value.trim(); if (ok && v) { pins[i].name = v; save(); } refreshAll(); };
    inp.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') fin(true); else if (ev.key === 'Escape') fin(false); };
    inp.onblur = () => fin(true);
    inp.onclick = ev => ev.stopPropagation();
  }

  star.onclick = () => { const c = o.cur(); if (c) togglePin(c); };
  more.onclick = () => {
    const r = more.getBoundingClientRect();
    const items: CtxItem[] = hidden.map(p => ({ label: p.name + '  —  ' + p.path, run: () => o.go(p.path) }));
    const rec = recent.filter(x => !same(x, o.cur())).slice(0, 8);
    if (rec.length) {
      items.push({ label: '── ' + t('Недавние') + ' ──', off: true, run: () => { /* header */ } });
      for (const p of rec) items.push({ label: p, run: () => o.go(p) });
    }
    items.push({ label: '── ' + t('Закреплённые') + ' ──', off: true, run: () => { /* header */ } });
    items.push({ label: t('Вернуть системные папки'), run: () => { void restoreSystem(); } });
    o.menu(r.right - 220, r.bottom + 2, items);
  };

  new ResizeObserver(() => fit()).observe(chips);
  const api = { refresh };
  bars.add(api);
  void seed();
  return { el, refresh };
}

/** A hint that appears 2 s after the mouse rests on the element (the native title delay can not be set). */
let hintEl: HTMLElement | null = null, hintTimer = 0;
function hideHint() { clearTimeout(hintTimer); hintEl?.remove(); hintEl = null; }
function delayedHint(el: HTMLElement, text: string) {
  el.addEventListener('mouseenter', () => {
    hideHint();
    hintTimer = window.setTimeout(() => {
      const r = el.getBoundingClientRect();
      const h = document.createElement('div'); h.className = 'qhint'; h.textContent = text;
      document.body.append(h);
      h.style.left = Math.max(4, Math.min(r.left, window.innerWidth - h.offsetWidth - 4)) + 'px';
      h.style.top = (r.bottom + 6) + 'px';
      hintEl = h;
    }, 2000);
  });
  for (const ev of ['mouseleave', 'mousedown', 'contextmenu']) el.addEventListener(ev, hideHint);
}
