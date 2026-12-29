// Git overview: branch, changed files, the diff of one file. Read-only (see src-tauri/src/git.rs).
// It asks git only when it is looked at (shown, the folder changes, the refresh button): no polling.
import type { PluginApi } from './types';
import { h } from './dom';

interface GitFile { x: string; y: string; path: string; orig: string | null }
interface Overview { root: string | null; branch: string; ahead: number; behind: number; files: GitFile[]; truncated: boolean }
interface Diff { text: string; truncated: boolean }
type Group = 'conflict' | 'staged' | 'changed' | 'new';

const isConflict = (f: GitFile) => f.x === 'U' || f.y === 'U' || (f.x === f.y && (f.x === 'A' || f.x === 'D'));
const DIFF_LINES = 3000;

export function mountGit(root: HTMLElement, api: PluginApi) {
  const t = api.t;
  const head = h('div', { class: 'githead' });
  const list = h('div', { class: 'gitlist' });
  const view = h('pre', { class: 'gitdiff mono', hidden: true });
  root.classList.add('gitpane');
  root.append(head, list, view);

  let seq = 0;          // a newer request makes older answers stale
  let shownKey = '';    // the file whose diff is open
  let repo = '';

  const groups: { id: Group; title: string; has: (f: GitFile) => boolean }[] = [
    { id: 'conflict', title: 'Конфликты', has: isConflict },
    { id: 'staged', title: 'Подготовлено к коммиту', has: f => !isConflict(f) && f.x !== ' ' && f.x !== '?' },
    { id: 'changed', title: 'Изменено', has: f => !isConflict(f) && f.y !== ' ' && f.y !== '?' },
    { id: 'new', title: 'Новые файлы', has: f => f.x === '?' },
  ];

  function closeDiff() { shownKey = ''; view.hidden = true; view.replaceChildren(); list.querySelectorAll('.gitrow.on').forEach(r => r.classList.remove('on')); }

  async function showDiff(f: GitFile, g: Group, row: HTMLElement) {
    const key = g + ':' + f.path;
    if (shownKey === key) { closeDiff(); return; }
    closeDiff(); shownKey = key; row.classList.add('on');
    view.hidden = false; view.textContent = t('Загрузка…');
    try {
      const d = await api.invoke<Diff>('git_file_diff', { root: repo, path: f.path, orig: f.orig, staged: g === 'staged', untracked: g === 'new' });
      if (shownKey !== key) return;
      const lines = d.text.split('\n');
      const out = lines.slice(0, DIFF_LINES).map(l => h('div', {
        class: l.startsWith('@@') ? 'gh' : l.startsWith('+') && !l.startsWith('+++') ? 'ga' : l.startsWith('-') && !l.startsWith('---') ? 'gd' : '',
      }, l || ' '));
      if (d.truncated || lines.length > DIFF_LINES) out.push(h('div', { class: 'gh' }, t('Показано не всё: различия слишком большие')));
      view.replaceChildren(...(d.text ? out : [h('div', {}, t('Различий в тексте нет'))]));
      view.scrollTop = 0;
    } catch (e) { if (shownKey === key) view.textContent = api.tErr(e); }
  }

  function title(text: string, extra?: HTMLElement) {
    const refreshBtn = h('button', { class: 'pbtn gitref', title: t('Обновить'), onclick: () => void refresh() }, '↻');
    head.replaceChildren(h('b', {}, text), ...(extra ? [extra] : []), refreshBtn);
  }

  async function refresh() {
    const my = ++seq;
    const cwd = api.cwd?.() ?? '';
    let o: Overview;
    try { o = await api.invoke<Overview>('git_overview', { cwd }); }
    catch (e) { if (my === seq) { closeDiff(); title('Git'); list.replaceChildren(h('div', { class: 'dimtxt' }, api.tErr(e))); } return; }
    if (my !== seq) return;
    closeDiff();
    if (!o?.root) { repo = ''; title('Git'); list.replaceChildren(h('div', { class: 'dimtxt' }, t('В этой папке нет репозитория Git'))); return; }
    repo = o.root;
    const sync = [o.ahead ? '↑' + o.ahead : '', o.behind ? '↓' + o.behind : ''].filter(Boolean).join(' ');
    title(o.branch, sync ? h('span', { class: 'dimtxt', title: t('Коммиты: ↑ не отправлены, ↓ не получены') }, sync) : undefined);
    head.title = o.root;
    const out: HTMLElement[] = [];
    for (const g of groups) {
      const fs = o.files.filter(g.has);
      if (!fs.length) continue;
      out.push(h('div', { class: 'gitgrp' }, `${t(g.title)} (${fs.length})`));
      for (const f of fs) {
        const code = g.id === 'staged' ? f.x : g.id === 'new' ? 'N' : g.id === 'conflict' ? '!' : f.y;
        const cut = f.path.lastIndexOf('/'), name = f.path.slice(cut + 1), dir = f.path.slice(0, Math.max(cut, 0));
        const row = h('button', { class: 'gitrow', title: f.orig ? `${f.orig} → ${f.path}` : f.path },
          h('span', { class: 'gitcode', 'data-c': code }, code), h('span', { class: 'gitname' }, name), h('span', { class: 'gitdir' }, dir));
        row.onclick = () => void showDiff(f, g.id, row);
        out.push(row);
      }
    }
    if (o.truncated) out.push(h('div', { class: 'dimtxt' }, t('Показаны не все файлы')));
    list.replaceChildren(...(out.length ? out : [h('div', { class: 'dimtxt' }, t('Изменений нет'))]));
  }

  const visible = () => root.getClientRects().length > 0;
  api.onCwd?.(() => { if (visible()) void refresh(); });
  // refresh when the panel or this tool comes into view
  new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) void refresh(); }).observe(head);
  title('Git');
}
