// Interface language: ru (source texts), uk, en. Default = the system (Windows) language; an explicit choice is stored.
import { D as dMain } from './i18n/main';
import { D as dDb } from './i18n/db';
import { D as dHttp } from './i18n/http';
import { D as dTools } from './i18n/tools';
import { D as dStatic } from './i18n/static';
import { D as dBackend } from './i18n/backend';
import { D as dExplorer } from './i18n/explorer';
import { D as dStt } from './i18n/stt';
import { D as dThemes } from './i18n/themes';
import { D as dBoot } from './i18n/boot';

export type Lang = 'ru' | 'uk' | 'en';
export type Dict = Record<string, { uk: string; en: string }>;
export const LANGS: { id: Lang; name: string }[] = [{ id: 'ru', name: 'Русский' }, { id: 'uk', name: 'Українська' }, { id: 'en', name: 'English' }];

const KEY = 'miniterm.lang.v1';
const isLang = (v: unknown): v is Lang => v === 'ru' || v === 'uk' || v === 'en';
export function systemLang(): Lang {
  const l = (navigator.languages?.[0] || navigator.language || 'en').toLowerCase();
  return l.startsWith('uk') ? 'uk' : l.startsWith('ru') ? 'ru' : 'en';
}
function load(): Lang {
  try { const v = localStorage.getItem(KEY); if (isLang(v)) return v; } catch { /* ignore */ }
  return systemLang();
}
export let lang: Lang = load();
/** True once the user picked a language explicitly (otherwise we follow the system). */
export const isExplicit = (): boolean => { try { return isLang(localStorage.getItem(KEY)); } catch { return false; } };
export function setLang(l: Lang) { lang = l; try { localStorage.setItem(KEY, l); } catch { /* ignore */ } document.documentElement.lang = l; }
document.documentElement.lang = lang;

const DICT: Dict = { ...dMain, ...dDb, ...dHttp, ...dTools, ...dStatic, ...dBackend, ...dExplorer, ...dStt, ...dThemes, ...dBoot };

/** A plugin brings its own translations (key = the Russian text). */
export function addStrings(d: Dict) { Object.assign(DICT, d); }

/** Translate a Russian source text; `{name}` placeholders are filled from vars. Unknown text stays Russian. */
export function t(ru: string, vars?: Record<string, string | number>): string {
  let s = lang === 'ru' ? ru : (DICT[ru]?.[lang as 'uk' | 'en'] ?? ru);
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
  return s;
}

/** Translate static markup in place: text nodes and title/placeholder/aria-label attributes whose text is a known key. */
export function translateDom(root: ParentNode = document.body) {
  if (lang === 'ru') return;
  const tr = (s: string) => { const k = s.trim(); const v = k && DICT[k]?.[lang as 'uk' | 'en']; return v ? s.replace(k, v) : s; };
  const w = document.createTreeWalker(root as Node, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const v = n.nodeValue ?? ''; const r = tr(v); if (r !== v) n.nodeValue = r; }
  (root as Element).querySelectorAll?.('[title],[placeholder],[aria-label]').forEach(el => {
    for (const a of ['title', 'placeholder', 'aria-label']) { const v = el.getAttribute(a); if (v) { const r = tr(v); if (r !== v) el.setAttribute(a, r); } }
  });
}

let errPats: { re: RegExp; key: string }[] | null = null;
/** Translate messages that come from the Rust side: each line is matched against the known templates (`{x}` = any text). */
export function tErr(msg: unknown): string {
  const text = typeof msg === 'string' ? msg : String(msg);
  if (lang === 'ru') return text;
  if (!errPats) {
    errPats = Object.keys({ ...dBackend, ...dExplorer }).filter(k => k.includes('{')).map(k => ({
      key: k, re: new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, m => '(?<' + m.slice(1, -1) + '>.*)') + '$', 's'),
    })).sort((a, b) => b.key.replace(/\{\w+\}/g, '').length - a.key.replace(/\{\w+\}/g, '').length);
  }
  return text.split('\n').map(line => {
    if (dBackend[line]) return t(line);
    for (const p of errPats!) { const m = p.re.exec(line); if (m) return t(p.key, (m.groups ?? {}) as Record<string, string>); }
    return line;
  }).join('\n');
}
