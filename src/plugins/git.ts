// Git tool: what is not committed, not pushed and not built; changed files, history and diffs; commit and push.
// It writes only on the commit and push buttons (see src-tauri/src/git.rs). It asks git only when it is looked at
// (shown, the folder changes, the refresh button): no polling. GitHub is asked about the pushed commit; the server itself is asked only by the button.
import type { PluginApi } from './types';
import { h } from './dom';
import { ic } from '../icons';

interface GitFile { x: string; y: string; path: string; orig: string | null; add?: number | null; del?: number | null }
interface Overview {
  root: string | null; branch: string; ahead: number; behind: number; files: GitFile[]; truncated: boolean;
  upstream?: string | null; remote_url?: string | null; unpushed?: number | null; pushed_head?: string | null; last_push?: { hash: string; time: number } | null;
}
interface Diff { text: string; truncated: boolean }
interface Commit { hash: string; author: string; time: number; subject: string; pushed: boolean | null }
interface Stat { path: string; orig: string | null; add: number | null; del: number | null }
interface CiRun { name: string; status: string; conclusion: string; url: string }
type Group = 'conflict' | 'staged' | 'changed' | 'new';
type Level = 'ok' | 'warn' | 'bad' | 'none';

const isConflict = (f: GitFile) => f.x === 'U' || f.y === 'U' || (f.x === f.y && (f.x === 'A' || f.x === 'D'));
const DIFF_LINES = 3000;
/** Files that usually hold secrets: never ticked for a commit by default. */
const SECRET = /(^|\/)(\.env(\.(?!example$|sample$|template$)[\w.-]+)?|id_(rsa|ed25519|ecdsa)|[^/]*\.(pem|key|pfx|p12|kdbx|mtkeys)|credentials(\.json)?|secrets?\.(json|ya?ml|toml)|settings\.local\.json)$/i;
const FOLDER_ROW = 3; // from this many files in one top folder there is a tick for the whole folder
const STORE = 'git.json';
/** `owner/repo` of a GitHub address, null for any other server. */
export const githubRepo = (url: string) => /^(?:https?:\/\/|ssh:\/\/git@|git@)github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url)?.[1] ?? null;
const when = (sec: number) => { const d = new Date(sec * 1000), p = (n: number) => String(n).padStart(2, '0'); return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`; };

export function mountGit(root: HTMLElement, api: PluginApi) {
  const t = api.t;
  const head = h('div', { class: 'githead' });
  const sum = h('div', { class: 'gitsum', hidden: true });
  const bar = h('div', { class: 'gitbar', hidden: true });
  const list = h('div', { class: 'gitlist' });
  const view = h('pre', { class: 'gitdiff mono', hidden: true });
  const message = h('textarea', { class: 'pin gitmsg', rows: 2, spellcheck: false, placeholder: t('Сообщение коммита') });
  const btnCommit = h('button', { class: 'pbtn', onclick: () => void doCommit(false) });
  const btnBoth = h('button', { class: 'pbtn', onclick: () => ask(true) }, t('Закоммитить и отправить'));
  const help = () => h('button', { class: 'pbtn gitlink', onclick: () => api.help?.('git') }, t('Как настроить'));
  const answer = h('div', { class: 'gitask', hidden: true }); // "push where?" and what came of the last action
  const commitBox = h('div', { class: 'gitcommitbox', hidden: true }, message, h('div', { class: 'prow' }, btnCommit, btnBoth, help()));
  root.classList.add('gitpane');
  root.append(head, sum, bar, list, commitBox, answer, view);

  let seq = 0;          // a newer request makes older answers stale
  let shownKey = '';    // the file whose diff is open
  let repo = '';
  let over: Overview | null = null;
  let commits: Commit[] | null = null;
  let tab: 'changes' | 'history' = 'changes';
  const openCommits = new Map<string, Stat[] | string>(); // hash -> its files, or why they could not be read
  const ciCache = new Map<string, { at: number; runs: CiRun[] }>();
  let accounts: Record<string, string> = {}; // GitHub owner -> the account to ask with
  const ticks = new Map<string, boolean>(); // the user's own ticks; other files have the default
  let working = false; // a commit or a push is running

  const groups: { id: Group; title: string; has: (f: GitFile) => boolean }[] = [
    { id: 'conflict', title: 'Конфликты', has: isConflict },
    { id: 'staged', title: 'Подготовлено к коммиту', has: f => !isConflict(f) && f.x !== ' ' && f.x !== '?' },
    { id: 'changed', title: 'Изменено', has: f => !isConflict(f) && f.y !== ' ' && f.y !== '?' },
    { id: 'new', title: 'Новые файлы', has: f => f.x === '?' },
  ];

  const search = h('input', { class: 'pin gitfind', spellcheck: false, placeholder: t('поиск…') });
  search.addEventListener('input', () => { closeDiff(); renderList(); });
  const tabChanges = h('button', { class: 'gittab', onclick: () => pickTab('changes') });
  const tabHistory = h('button', { class: 'gittab', onclick: () => pickTab('history') });
  bar.append(tabChanges, tabHistory, search);

  function closeDiff() { shownKey = ''; view.hidden = true; view.replaceChildren(); list.querySelectorAll('.gitrow.on').forEach(r => r.classList.remove('on')); }

  async function openDiff(key: string, row: HTMLElement, load: () => Promise<Diff>) {
    if (shownKey === key) { closeDiff(); return; }
    closeDiff(); shownKey = key; row.classList.add('on');
    view.hidden = false; view.textContent = t('Загрузка…');
    try {
      const d = await load();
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

  const iconBtn = (name: string, label: string, run: () => void) => h('button', { class: 'ib sm', title: label, innerHTML: ic(name, 12), onclick: run });
  const counts = (add?: number | null, del?: number | null) => add == null && del == null ? null
    : h('span', { class: 'gitnum' }, h('span', { class: 'na' }, '+' + (add ?? 0)), ' ', h('span', { class: 'nd' }, '−' + (del ?? 0)));

  // ---------- what goes into the commit ----------
  const ticked = (f: GitFile) => !isConflict(f) && (ticks.get(f.path) ?? (f.x !== '?' && !SECRET.test(f.path)));
  const chosen = () => over?.files.filter(ticked) ?? [];
  function tickBox(files: GitFile[], label: string) {
    const box = h('input', { type: 'checkbox', class: 'gittick', title: label, 'aria-label': label });
    const n = files.filter(ticked).length;
    box.checked = n > 0 && n === files.length;
    box.indeterminate = n > 0 && n < files.length;
    box.addEventListener('change', () => { for (const f of files) ticks.set(f.path, box.checked); renderList(); });
    return box;
  }

  function fileLine(code: string, path: string, orig: string | null, nums: HTMLElement | null, run: (row: HTMLElement) => void, tick?: HTMLElement) {
    const cut = path.lastIndexOf('/'), name = path.slice(cut + 1), dir = path.slice(0, Math.max(cut, 0));
    const row = h('button', { class: 'gitrow', title: orig ? `${orig} → ${path}` : path },
      h('span', { class: 'gitcode', 'data-c': code }, code), h('span', { class: 'gitname' }, name), h('span', { class: 'gitdir' }, dir), nums);
    row.onclick = () => run(row);
    if (SECRET.test(path)) row.append(h('span', { class: 'gitsecret', title: t('Похоже на файл с паролями или ключами') }, '⚠'));
    return h('div', { class: 'gitline' }, ...(tick ? [tick] : []), row, h('span', { class: 'gitact' },
      iconBtn('copy', t('Скопировать путь'), () => api.copy(path)),
      iconBtn('folder-open', t('Открыть папку'), () => { void api.invoke('open_default', { path: dir ? `${repo}/${dir}` : repo }).catch(() => { /* the folder is gone */ }); })));
  }

  const note = (text: string) => h('div', { class: 'dimtxt' }, text);
  const matches = (text: string) => text.toLowerCase().includes(search.value.trim().toLowerCase());

  function renderChanges(o: Overview): HTMLElement[] {
    const out: HTMLElement[] = [];
    for (const g of groups) {
      const fs = o.files.filter(f => g.has(f) && matches(f.path));
      if (!fs.length) continue;
      const tickable = g.id !== 'conflict';
      out.push(h('label', { class: 'gitgrp' }, ...(tickable ? [tickBox(fs, t('Отметить всю группу'))] : []), `${t(g.title)} (${fs.length})`));
      const top = (p: string) => p.includes('/') ? p.slice(0, p.indexOf('/')) : '';
      let folder = '';
      for (const f of [...fs].sort((a, b) => a.path.localeCompare(b.path))) {
        const dir = top(f.path);
        if (tickable && dir && dir !== folder) {
          const inside = fs.filter(x => top(x.path) === dir);
          if (inside.length >= FOLDER_ROW) out.push(h('label', { class: 'gitgrp gitfolder' }, tickBox(inside, t('Отметить всю папку')), `${dir}/ (${inside.length})`));
        }
        folder = dir;
        const code = g.id === 'staged' ? f.x : g.id === 'new' ? 'N' : g.id === 'conflict' ? '!' : f.y;
        out.push(fileLine(code, f.path, f.orig, counts(f.add, f.del), row => void openDiff(g.id + ':' + f.path, row,
          () => api.invoke<Diff>('git_file_diff', { root: repo, path: f.path, orig: f.orig, staged: g.id === 'staged', untracked: g.id === 'new' })),
          tickable ? tickBox([f], t('Включить в коммит')) : undefined));
      }
    }
    if (o.truncated) out.push(note(t('Показаны не все файлы')));
    return out.length ? out : [note(search.value.trim() ? t('Ничего не найдено') : t('Изменений нет'))];
  }

  function renderHistory(): HTMLElement[] {
    if (!commits) return [note(t('Загрузка…'))];
    const out: HTMLElement[] = [];
    for (const c of commits.filter(x => matches(`${x.subject} ${x.author} ${x.hash}`))) {
      const open = openCommits.get(c.hash);
      const state = c.pushed === null ? '' : c.pushed ? t('отправлен на сервер') : t('только у вас, не отправлен');
      const row = h('button', { class: 'gitcommit', title: `${c.hash.slice(0, 8)}${state ? ' · ' + state : ''}`, 'aria-expanded': String(open !== undefined) },
        h('span', { class: 'gitmark ' + (c.pushed === false ? 'warn' : c.pushed ? 'ok' : 'none') }, c.pushed === false ? '↑' : c.pushed ? '✓' : '·'),
        h('span', { class: 'gitsubj' }, c.subject), h('span', { class: 'gitmeta' }, `${c.author} · ${when(c.time)}`));
      row.onclick = () => void toggleCommit(c.hash);
      out.push(row);
      if (open === undefined) continue;
      if (typeof open === 'string') { out.push(note(open)); continue; }
      out.push(h('div', { class: 'gitfiles' },
        h('div', { class: 'gitgrp' }, `${c.hash.slice(0, 8)} · ${t('файлов: {n}', { n: open.length })}`, iconBtn('copy', t('Скопировать номер коммита'), () => api.copy(c.hash))),
        ...open.map(f => fileLine('·', f.path, f.orig, counts(f.add, f.del), r => void openDiff(c.hash + ':' + f.path, r,
          () => api.invoke<Diff>('git_commit_diff', { root: repo, hash: c.hash, path: f.path, orig: f.orig }))))));
    }
    return out.length ? out : [note(search.value.trim() ? t('Ничего не найдено') : t('Коммитов пока нет'))];
  }

  async function toggleCommit(hash: string) {
    closeDiff();
    if (openCommits.delete(hash)) { renderList(); return; }
    const my = seq;
    let files: Stat[] | string;
    try { files = await api.invoke<Stat[]>('git_commit_files', { root: repo, hash }); }
    catch (e) { files = api.tErr(e); }
    if (my !== seq) return;
    openCommits.set(hash, files); renderList();
  }

  function renderList() {
    if (!over?.root) return;
    tabChanges.textContent = `${t('Изменения')} (${over.files.length})`;
    tabHistory.textContent = t('История');
    tabChanges.classList.toggle('on', tab === 'changes');
    tabHistory.classList.toggle('on', tab === 'history');
    const scroll = list.scrollTop;
    list.replaceChildren(...(tab === 'changes' ? renderChanges(over) : renderHistory()));
    list.scrollTop = scroll;
    renderCommit();
  }

  function renderCommit() {
    commitBox.hidden = tab !== 'changes' || !over?.files.length;
    const n = chosen().length;
    btnCommit.textContent = t('Закоммитить ({n})', { n });
    btnCommit.disabled = btnBoth.disabled = working || !n || !message.value.trim();
    btnBoth.hidden = over?.unpushed == null;
  }
  message.addEventListener('input', () => { answer.hidden = true; renderCommit(); });

  function say(level: Level, text: string, extra?: HTMLElement) {
    answer.className = 'gitask ' + level; answer.replaceChildren(h('span', {}, text), ...(extra ? [extra] : [])); answer.hidden = false;
  }

  /** Nothing leaves the computer before the user has seen where to and how much. */
  function ask(commitFirst: boolean) {
    if (!over || working) return;
    const to = over.upstream ?? over.branch, count = (over.unpushed ?? 0) + (commitFirst ? 1 : 0);
    const text = commitFirst ? t('Закоммитить файлов: {n} и отправить коммитов: {count} в {to}?', { n: chosen().length, count, to })
      : t('Отправить коммитов: {count} в {to}?', { count, to });
    say('warn', text, h('span', { class: 'prow' },
      h('button', { class: 'pbtn gityes', onclick: () => void (commitFirst ? doCommit(true) : doPush()) }, t('Отправить')),
      h('button', { class: 'pbtn', onclick: () => { answer.hidden = true; } }, t('Отмена'))));
  }

  /** Runs one write; the repository it was started in stays the target even if the tab is switched meanwhile. */
  async function act(doing: string, run: (root: string) => Promise<string>) {
    if (working) return;
    const target = repo;
    working = true; renderCommit(); say('none', doing);
    let level: Level = 'ok', text: string;
    try { text = await run(target); }
    catch (e) { level = 'bad'; text = api.tErr(e); }
    working = false;
    await refresh();
    say(level, repo === target ? text : `${target}: ${text}`, level === 'bad' ? help() : undefined);
  }

  const push = async (target: string) => t('Отправлено в {to}', { to: await api.invoke<string>('git_push', { root: target }) });
  const doPush = () => act(t('Отправляю…'), push);
  function doCommit(andPush: boolean) {
    const text = message.value, paths = chosen().flatMap(f => f.orig ? [f.orig, f.path] : [f.path]);
    return act(t('Коммичу…'), async target => {
      await api.invoke('git_commit', { root: target, paths, message: text });
      message.value = ''; ticks.clear();
      if (!andPush) return t('Коммит сделан');
      try { return await push(target); }
      catch (e) { throw t('Коммит сделан, но не отправлен: {e}', { e: api.tErr(e) }); }
    });
  }

  async function loadHistory() {
    const my = seq;
    let got: Commit[];
    try { got = await api.invoke<Commit[]>('git_history', { root: repo }) ?? []; }
    catch (e) { if (my === seq && tab === 'history') list.replaceChildren(note(api.tErr(e))); return; }
    if (my !== seq) return;
    commits = got; renderList();
  }

  function pickTab(next: 'changes' | 'history') {
    closeDiff(); tab = next; list.scrollTop = 0; renderList();
    if (tab === 'history' && !commits) void loadHistory();
  }

  // ---------- the summary: where the work is stuck ----------
  const sumLine = (level: Level, ...kids: (Node | string)[]) => h('div', { class: 'gitstat ' + level }, h('span', { class: 'gitdot' }), ...kids);

  function renderSummary(o: Overview) {
    const lines: HTMLElement[] = [];
    const add = o.files.reduce((n, f) => n + (f.add ?? 0), 0), del = o.files.reduce((n, f) => n + (f.del ?? 0), 0);
    lines.push(o.files.length
      ? sumLine('warn', t('Не закоммичено: файлов {n}', { n: o.files.length }), add || del ? counts(add, del)! : '')
      : sumLine('ok', t('Всё закоммичено')));
    const behind = o.behind ? ' · ' + t('на сервере новых: {n}', { n: o.behind }) : '';
    lines.push(o.unpushed == null ? sumLine('none', t('Нет удалённого репозитория'))
      : o.unpushed ? sumLine('warn', t('Не отправлено коммитов: {n}', { n: o.unpushed }) + behind, pushButton(o))
      : sumLine(o.behind ? 'warn' : 'ok', t('Все коммиты отправлены') + behind));
    if (!o.upstream && o.unpushed != null) lines.push(sumLine('none', t('Эту ветку на сервер ещё не отправляли'), ...(o.unpushed ? [] : [pushButton(o)])));
    if (o.upstream) {
      const result = h('span', { class: 'gitres' });
      const check = h('button', { class: 'pbtn', title: t('Спросить у сервера, что на нём сейчас (ничего не меняет)'), onclick: () => void checkServer(o, check, result) }, t('Проверить на сервере'));
      lines.push(sumLine('none', o.last_push ? t('Последний пуш: {when}, {hash}', { when: when(o.last_push.time), hash: o.last_push.hash.slice(0, 8) }) : t('С этого компьютера эту ветку не пушили'), check, result));
    }
    const gh = o.remote_url && o.pushed_head ? githubRepo(o.remote_url) : null;
    if (gh) {
      const ci = h('div', { class: 'gitci' });
      lines.push(ci);
      void loadCi(gh, o.pushed_head!, ci, false);
    }
    sum.replaceChildren(...lines);
    sum.hidden = false;
  }

  function pushButton(o: Overview) {
    return h('button', { class: 'pbtn', disabled: o.behind > 0, title: o.behind ? t('Сначала заберите новые коммиты: git pull') : '', onclick: () => ask(false) }, t('Отправить…'));
  }

  async function checkServer(o: Overview, button: HTMLButtonElement, result: HTMLElement) {
    button.disabled = true; result.className = 'gitres'; result.textContent = t('Спрашиваю сервер…');
    try {
      const r = await api.invoke<{ server: string | null; has_head: boolean }>('git_remote_check', { root: repo });
      const short = r.server?.slice(0, 8) ?? '';
      const [level, text]: [Level, string] = r.has_head ? ['ok', t('на сервере всё есть')]
        : !r.server ? ['bad', t('такой ветки на сервере нет')]
        : r.server === o.pushed_head ? ['bad', t('ваших новых коммитов на сервере нет ({hash})', { hash: short })]
        : ['warn', t('на сервере другие коммиты ({hash}): сделайте git fetch', { hash: short })];
      result.className = 'gitres ' + level; result.textContent = text;
    } catch (e) { result.className = 'gitres bad'; result.textContent = api.tErr(e); }
    button.disabled = false;
  }

  async function loadCi(gh: string, sha: string, box: HTMLElement, force: boolean) {
    const owner = gh.split('/')[0], key = gh + '@' + sha, short = sha.slice(0, 8);
    const draw = (runs: CiRun[]) => {
      const bad = runs.find(r => ['failure', 'timed_out', 'startup_failure'].includes(r.conclusion));
      const busy = runs.find(r => r.status !== 'completed');
      const stopped = runs.find(r => r.conclusion === 'cancelled' || r.conclusion === 'action_required');
      const run = bad ?? busy ?? stopped ?? runs[0];
      const [level, text]: [Level, string] = !run ? ['none', t('Для коммита {hash} сборок нет', { hash: short })]
        : bad ? ['bad', t('Сборка упала: {name} ({hash})', { name: run.name, hash: short })]
        : busy ? ['warn', t('Сборка идёт: {name} ({hash})', { name: run.name, hash: short })]
        : stopped ? ['warn', t('Сборка не доведена до конца: {name} ({hash})', { name: run.name, hash: short })]
        : ['ok', t('Сборка прошла ({hash})', { hash: short })];
      const open = run && /^https:\/\/github\.com\//.test(run.url)
        ? h('button', { class: 'pbtn', onclick: () => void api.invoke('open_default', { path: run.url }) }, h('span', {}, t('открыть')), h('span', { innerHTML: ic('arrow-right', 11) })) : '';
      box.replaceChildren(sumLine(level, text, open, iconBtn('refresh', t('Проверить сборку ещё раз'), () => void loadCi(gh, sha, box, true))));
    };
    const hit = ciCache.get(key);
    if (hit && !force && (Date.now() - hit.at < 30_000 || (hit.runs.length && hit.runs.every(r => r.status === 'completed')))) { draw(hit.runs); return; }
    box.replaceChildren(sumLine('none', t('Проверяю сборку…')));
    try {
      const ask = (user: string) => api.invoke<CiRun[]>('ci_commit', { repo: gh, sha, user });
      // no account chosen: the only sign-in there is, else the one named like the owner of the repository
      const runs = await (accounts[owner] ? ask(accounts[owner]) : ask('').catch(() => ask(owner))) ?? [];
      ciCache.set(key, { at: Date.now(), runs });
      draw(runs);
    } catch (e) {
      // usually the wrong GitHub account: let the user name the one that sees this repository
      const who = h('input', { class: 'pin gitwho', spellcheck: false, value: accounts[owner] ?? '', placeholder: t('аккаунт GitHub') });
      const use = () => {
        accounts[owner] = who.value.trim();
        void api.invoke('store_write', { name: STORE, text: JSON.stringify({ accounts }) });
        void loadCi(gh, sha, box, true);
      };
      who.addEventListener('keydown', ev => { if (ev.key === 'Enter') use(); });
      box.replaceChildren(sumLine('none', t('Сборку узнать не удалось: {e}', { e: api.tErr(e) })),
        h('div', { class: 'prow' }, who, h('button', { class: 'pbtn', onclick: use }, t('Проверить'))));
    }
  }

  function title(text: string, extra?: HTMLElement) {
    const refreshBtn = h('button', { class: 'pbtn gitref', title: t('Обновить'), onclick: () => void refresh() }, '↻');
    head.replaceChildren(h('b', {}, text), ...(extra ? [extra] : []), refreshBtn);
  }

  function nothing(text: string) {
    repo = ''; over = null; sum.hidden = true; bar.hidden = true; commitBox.hidden = true;
    title('Git'); list.replaceChildren(note(text));
  }

  let accountsRead: Promise<void> | null = null;
  const readAccounts = () => accountsRead ??= (async () => {
    try { const txt = await api.invoke<string>('store_read', { name: STORE }); if (txt) accounts = (JSON.parse(txt) as { accounts?: Record<string, string> }).accounts ?? {}; }
    catch { /* first run */ }
  })();

  async function refresh() {
    const my = ++seq;
    const cwd = api.cwd?.() ?? '';
    let o: Overview;
    await readAccounts();
    try { o = await api.invoke<Overview>('git_overview', { cwd }); }
    catch (e) { if (my === seq) { closeDiff(); nothing(api.tErr(e)); } return; }
    if (my !== seq) return;
    closeDiff(); answer.hidden = true;
    if (!o?.root) { nothing(t('В этой папке нет репозитория Git')); return; }
    if (o.root !== repo) { openCommits.clear(); search.value = ''; ticks.clear(); message.value = ''; }
    repo = o.root; over = o; commits = null;
    const sync = [o.ahead ? '↑' + o.ahead : '', o.behind ? '↓' + o.behind : ''].filter(Boolean).join(' ');
    title(o.branch, sync ? h('span', { class: 'dimtxt', title: t('Коммиты: ↑ не отправлены, ↓ не получены') }, sync) : undefined);
    head.title = o.root;
    renderSummary(o);
    bar.hidden = false;
    renderList();
    if (tab === 'history') void loadHistory();
  }

  const visible = () => root.getClientRects().length > 0;
  api.onCwd?.(() => { if (visible()) void refresh(); });
  // refresh when the panel or this tool comes into view
  new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) void refresh(); }).observe(head);
  title('Git');
}
