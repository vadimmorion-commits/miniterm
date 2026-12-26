/** Quick phrases: the few things typed into chats over and over. Ctrl+Shift+Space (or the button) lists them over the
 *  active pane; a click or a digit puts the phrase into it. Enter is pressed for the user only where the phrase says so. */
import { lang, t } from './i18n';

export interface Phrase { text: string; send: boolean }

const KEY = 'miniterm.phrases.v1';
const DEFAULTS: Record<string, [string, string, string]> = {
  ru: ['продолжай', 'комит пуш', 'комит пуш деплой'],
  uk: ['продовжуй', 'коміт пуш', 'коміт пуш деплой'],
  en: ['continue', 'commit and push', 'commit, push and deploy'],
};

export function loadPhrases(): Phrase[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null') as unknown;
    if (Array.isArray(v)) return v.filter(x => x && typeof x.text === 'string').map(x => ({ text: x.text as string, send: x.send === true }));
  } catch { /* damaged: defaults */ }
  // "continue" is harmless and goes at once; the ones that publish wait for the user's Enter
  return (DEFAULTS[lang] ?? DEFAULTS.ru).map((text, i) => ({ text, send: i === 0 }));
}
const store = (list: Phrase[]) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* full */ } };

interface Opts {
  /** The element of the pane the phrase will go to (nothing to show the list over = no list). */
  pane: () => HTMLElement | undefined;
  insert: (p: Phrase) => void;
  edit: () => void;
  focus: () => void;
}

let opts: Opts;
let box: HTMLElement | null = null;

export function initPhrases(o: Opts) {
  opts = o;
  window.addEventListener('keydown', e => {
    if (!box || e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || (e.ctrlKey && e.shiftKey && e.code === 'Space')) return;
    const rows = Array.from(box.querySelectorAll<HTMLButtonElement>('.phrase'));
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    const digit = !e.ctrlKey && !e.altKey ? /^(?:Digit|Numpad)([1-9])$/.exec(e.code) : null;
    if (digit) { stop(); rows[Number(digit[1]) - 1]?.click(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      stop();
      const at = rows.findIndex(r => r.classList.contains('on')), next = (at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      rows.forEach((r, i) => r.classList.toggle('on', i === next));
    } else if (e.key === 'Enter') { stop(); box.querySelector<HTMLButtonElement>('.phrase.on')?.click(); }
    else if (e.key === 'Escape') { stop(); closePhrases(); opts.focus(); }
    else closePhrases(); // anything else is meant for the terminal
  }, true);
  window.addEventListener('mousedown', e => { if (box && !box.contains(e.target as Node) && !(e.target as HTMLElement).closest('#btnPhrases')) closePhrases(); }, true);
  window.addEventListener('blur', () => closePhrases());
}

export function closePhrases() { box?.remove(); box = null; }

export function togglePhrases() {
  if (box) { closePhrases(); opts.focus(); return; }
  const host = opts.pane();
  if (!host) return;
  box = document.createElement('div'); box.id = 'phrases';
  loadPhrases().filter(p => p.text.trim()).forEach((p, i) => {
    const row = document.createElement('button'); row.className = i ? 'phrase' : 'phrase on';
    const n = document.createElement('kbd'); n.textContent = i < 9 ? String(i + 1) : '';
    const s = document.createElement('span'); s.className = 'ptext'; s.textContent = p.text;
    const h = document.createElement('span'); h.className = 'dimtxt'; h.textContent = p.send ? t('отправит') : t('вставит');
    row.append(n, s, h);
    row.onclick = () => { closePhrases(); opts.insert(p); };
    box!.append(row);
  });
  const ed = document.createElement('button'); ed.className = 'pedit'; ed.textContent = t('Изменить список…');
  ed.onclick = () => { closePhrases(); opts.edit(); };
  box.append(ed);
  const r = host.getBoundingClientRect();
  box.style.left = `${r.left + 12}px`;
  box.style.bottom = `${Math.max(8, window.innerHeight - r.bottom + 12)}px`;
  document.body.append(box);
}

/** The list editor in the settings. */
export function phraseEditor(root: HTMLElement) {
  const list = loadPhrases();
  const draw = () => {
    root.replaceChildren();
    const head = document.createElement('span'); head.className = 'lbl2'; head.textContent = t('Быстрые фразы (Ctrl+Shift+Пробел)');
    root.append(head);
    list.forEach((p, i) => {
      const row = document.createElement('div'); row.className = 'phrow';
      const inp = document.createElement('input'); inp.className = 'field'; inp.value = p.text; inp.spellcheck = false;
      inp.oninput = () => { p.text = inp.value; store(list); };
      const lab = document.createElement('label'); lab.className = 'icb';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = p.send;
      cb.onchange = () => { p.send = cb.checked; store(list); };
      const txt = document.createElement('span'); txt.textContent = t('сразу отправлять');
      lab.append(cb, txt);
      const del = document.createElement('button'); del.className = 'btn'; del.textContent = '×'; del.title = t('Удалить');
      del.onclick = () => { list.splice(i, 1); store(list); draw(); };
      row.append(inp, lab, del); root.append(row);
    });
    const add = document.createElement('button'); add.className = 'btn padd'; add.textContent = t('Добавить фразу');
    add.onclick = () => { list.push({ text: '', send: false }); store(list); draw(); root.querySelector<HTMLInputElement>('.phrow:last-of-type input')?.focus(); };
    root.append(add);
  };
  draw();
}
