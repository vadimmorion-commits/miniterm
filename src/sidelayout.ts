/**
 * Smart layout of the left sidebar: chat tabs on top, plugin section (saved HTTP requests) below.
 * - the splitter between them can be dragged (double-click = back to automatic);
 * - in automatic mode the area you are working in gets priority, the other one is squeezed;
 * - chat tabs that do not fit are scrolled (wheel over the list only); strips at the edges tell how many are
 *   above/below and which states they are in, so a tab waiting for an answer is never out of sight unnoticed;
 * - plugin rows that do not fit are folded into a "ещё N" popup; picking one jumps straight to it.
 * Rows take part by having class `fitrow` (+ optional data-label); a row is "current" when it
 * has class `active` or `cur`. Picking from the popup just clicks the row.
 */
import { t } from './i18n';
export type Area = 'chat' | 'req';
interface Opts {
  side: HTMLElement; head: HTMLElement; tablist: HTMLElement; split: HTMLElement; plug: HTMLElement;
  getSplit(): number | null; setSplit(v: number | null): void;
}
const MIN = 96;
const MORE_H = 30;
const isCur = (r: HTMLElement) => r.classList.contains('active') || r.classList.contains('cur');

export function initSideLayout(o: Opts) {
  let area: Area = 'chat';
  let raf = 0;
  const obs = new MutationObserver(() => schedule());
  const watch = () => { obs.observe(o.tablist, { childList: true, subtree: true }); obs.observe(o.plug, { childList: true, subtree: true }); };
  let pop: HTMLElement | null = null;
  const closePop = () => { pop?.remove(); pop = null; };

  function openPop(btn: HTMLElement, rows: HTMLElement[]) {
    closePop();
    const p = document.createElement('div'); p.className = 'fitpop';
    for (const r of rows) {
      const it = document.createElement('div'); it.className = 'fitpop-i';
      it.textContent = r.dataset.label || (r.textContent ?? '').trim();
      it.onclick = () => { closePop(); r.click(); };
      p.append(it);
    }
    document.body.append(p); pop = p;
    const b = btn.getBoundingClientRect();
    p.style.left = Math.max(8, Math.min(b.left, window.innerWidth - p.offsetWidth - 8)) + 'px';
    const below = window.innerHeight - b.bottom;
    if (below > p.offsetHeight + 8 || below > b.top) { p.style.top = b.bottom + 4 + 'px'; p.style.maxHeight = below - 12 + 'px'; }
    else { p.style.bottom = window.innerHeight - b.top + 4 + 'px'; p.style.maxHeight = b.top - 12 + 'px'; }
  }
  window.addEventListener('mousedown', e => { if (pop && !pop.contains(e.target as Node)) closePop(); }, true);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') closePop(); }, true);

  // ---------- chat tabs: a scrolled list with "N above / N below" strips over its edges ----------
  const STRIP_H = 26;
  const STATES = ['ask', 'busy', 'quiet'] as const;
  const list = o.tablist;
  const tabRows = () => [...list.querySelectorAll<HTMLElement>('.fitrow')];
  const strip = (dir: -1 | 1) => {
    const s = document.createElement('div'); s.className = 'tabmore ' + (dir < 0 ? 'up' : 'down'); s.hidden = true;
    o.side.append(s);
    s.addEventListener('wheel', e => { list.scrollTop += e.deltaY; }, { passive: true });
    return s;
  };
  const up = strip(-1), down = strip(1);

  /** Scroll so that the row is fully visible and not covered by a strip. */
  function reveal(r: HTMLElement) {
    const top = r.offsetTop - STRIP_H, bottom = r.offsetTop + r.offsetHeight + STRIP_H - list.clientHeight;
    if (list.scrollTop > top) list.scrollTop = top;
    else if (list.scrollTop < bottom) list.scrollTop = bottom;
  }

  function fillStrip(s: HTMLElement, dir: -1 | 1, hidden: HTMLElement[]) {
    s.hidden = !hidden.length;
    if (s.hidden) return;
    const label = document.createElement('span');
    const arrow = document.createElement('b'); arrow.textContent = dir < 0 ? '▲' : '▼';
    const text = document.createElement('span'); text.className = 'tx';
    text.textContent = dir < 0 ? t('{n} выше', { n: hidden.length }) : t('{n} ниже', { n: hidden.length });
    label.append(arrow, text);
    const dots = document.createElement('span'); dots.className = 'dots';
    for (const st of STATES) {
      const n = hidden.filter(r => r.querySelector('.wdot.' + st)).length;
      if (!n) continue;
      const d = document.createElement('i'); d.className = st; dots.append(d);
      if (n > 1) dots.append(String(n));
    }
    s.replaceChildren(label, dots);
    // a waiting tab: the click leads to the nearest one; otherwise one page further
    const asking = hidden.filter(r => r.querySelector('.wdot.ask'));
    const target = dir < 0 ? asking[asking.length - 1] : asking[0];
    s.classList.toggle('ask', !!target);
    s.onclick = () => { if (target) reveal(target); else list.scrollTop += dir * Math.max(40, list.clientHeight - 2 * STRIP_H); };
  }

  function strips() {
    const h = list.clientHeight, y = list.scrollTop;
    const from = y > 2 ? y + STRIP_H : y;
    const to = y + h < list.scrollHeight - 2 ? y + h - STRIP_H : y + h;
    const rows = tabRows();
    const mid = (r: HTMLElement) => r.offsetTop + r.offsetHeight / 2;
    fillStrip(up, -1, rows.filter(r => mid(r) < from));
    fillStrip(down, 1, rows.filter(r => mid(r) > to));
    for (const s of [up, down]) { s.style.left = list.offsetLeft + 'px'; s.style.width = list.offsetWidth + 'px'; }
    up.style.top = list.offsetTop + 'px';
    down.style.top = list.offsetTop + h - STRIP_H + 'px';
  }
  list.addEventListener('scroll', strips, { passive: true });

  // the list follows the current tab only when it changes, so it does not fight the wheel
  let shownCur = '';
  function followCurrent() {
    const rows = tabRows(); const i = rows.findIndex(isCur);
    const key = i < 0 ? '' : i + ':' + (rows[i].dataset.label ?? '');
    if (key && key !== shownCur) reveal(rows[i]);
    shownCur = key;
    strips();
  }

  function reset(c: HTMLElement): HTMLElement[] {
    c.querySelectorAll('.fitmore').forEach(x => x.remove());
    const rows = [...c.querySelectorAll<HTMLElement>('.fitrow')];
    rows.forEach(r => { r.hidden = false; });
    return rows;
  }

  function fit(c: HTMLElement, rows: HTMLElement[]) {
    if (!rows.length) return;
    const room = c.clientHeight - 6;
    const last = rows[rows.length - 1];
    if (last.offsetTop + last.offsetHeight <= room) return;
    const tops = rows.map(r => r.offsetTop);
    const hs = rows.map((r, i) => (i < rows.length - 1 ? tops[i + 1] - tops[i] : r.offsetHeight));
    const budget = room - MORE_H - tops[0];
    const ai = rows.findIndex(isCur);
    let used = ai >= 0 ? hs[ai] : 0;
    let stop = false;
    const hide: HTMLElement[] = [];
    rows.forEach((r, i) => {
      if (i === ai) return;
      if (!stop && used + hs[i] <= budget) used += hs[i];
      else { stop = true; hide.push(r); }
    });
    hide.forEach(r => { r.hidden = true; });
    const items = hide.filter(r => !r.classList.contains('sgrp'));
    if (!items.length) return;
    const more = document.createElement('div'); more.className = 'fitmore';
    more.textContent = t('⋯ ещё {n} ▾', { n: items.length });
    more.onclick = () => openPop(more, items);
    c.append(more);
  }

  function layout() {
    raf = 0;
    if (o.side.hidden) { up.hidden = down.hidden = true; return; }
    obs.disconnect();
    // collapsing/expanding the panel below resets inner scrollers (tool trees): remember and put back
    const keep = [list, ...o.plug.querySelectorAll<HTMLElement>('[data-keepscroll]')].map(e => [e, e.scrollTop] as const);
    const restore = () => { for (const [e, t] of keep) if (e.scrollTop !== t) e.scrollTop = t; };
    const plugOn = !o.plug.hidden;
    o.split.hidden = !plugOn;
    const prows = plugOn ? reset(o.plug) : [];
    o.tablist.style.flex = 'none'; o.tablist.style.height = 'auto';
    o.plug.style.flex = 'none'; o.plug.style.height = 'auto';
    const avail = o.side.clientHeight - o.head.offsetHeight - (plugOn ? o.split.offsetHeight : 0);
    if (!plugOn) {
      o.tablist.style.flex = '1 1 0'; o.tablist.style.height = '';
      o.plug.style.flex = ''; o.plug.style.height = '';
      restore(); followCurrent();
      watch(); obs.takeRecords();
      return;
    }
    const natC = o.tablist.offsetHeight, natR = o.plug.offsetHeight;
    let chatH: number;
    const frac = o.getSplit();
    if (frac != null) chatH = Math.round(Math.min(avail - MIN, Math.max(MIN, frac * avail)));
    else if (natC + natR <= avail) chatH = natC;
    else if (area === 'chat') chatH = Math.min(natC, avail - Math.min(natR, MIN));
    else chatH = avail - Math.min(natR, avail - Math.min(natC, MIN));
    chatH = Math.max(Math.min(natC, MIN), chatH);
    o.tablist.style.flex = `0 0 ${chatH}px`; o.tablist.style.height = '';
    o.plug.style.flex = '1 1 0'; o.plug.style.height = '';
    fit(o.plug.querySelector<HTMLElement>('.sideplug-sec:not([hidden])') ?? o.plug, prows);
    restore(); followCurrent();
    watch(); obs.takeRecords();
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(layout); }

  // priority follows where the user is working
  window.addEventListener('mousedown', e => {
    const t = e.target as HTMLElement;
    const a: Area | null = t.closest('#sideplug, #tools') ? 'req' : t.closest('#main, #tablist') ? 'chat' : null;
    if (a && a !== area) { area = a; schedule(); }
  }, true);

  // splitter
  o.split.addEventListener('mousedown', ev => {
    ev.preventDefault();
    const move = (m: MouseEvent) => {
      const top = o.tablist.getBoundingClientRect().top;
      const avail = o.side.clientHeight - o.head.offsetHeight - o.split.offsetHeight;
      o.setSplit(Math.min(0.9, Math.max(0.1, (m.clientY - top) / avail)));
      schedule();
    };
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  });
  o.split.addEventListener('dblclick', () => { o.setSplit(null); schedule(); });

  new ResizeObserver(() => schedule()).observe(o.side);
  watch();
  schedule();
  return { schedule, setArea: (a: Area) => { area = a; schedule(); } };
}
