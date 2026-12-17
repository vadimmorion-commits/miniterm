// Terminal fonts. Every font is bundled (@fontsource, imported in main.ts), so it works offline.
// `cyr: false` = the font has no Cyrillic glyphs; those characters fall back to the next family in the list.
import { t } from './i18n';

const TAIL = "'JetBrains Mono Variable', 'Cascadia Mono', Consolas, monospace";

/** Interface (non-terminal) fonts: a short list of sans fonts with Cyrillic and similar metrics, so the layout never breaks. */
export const UI_FONTS: { id: string; name: string; fam: string }[] = [
  { id: 'manrope', name: 'Manrope', fam: "'Manrope Variable', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'inter', name: 'Inter', fam: "'Inter Variable', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'plex-sans', name: 'IBM Plex Sans', fam: "'IBM Plex Sans', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'source-sans', name: 'Source Sans 3', fam: "'Source Sans 3 Variable', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'roboto', name: 'Roboto', fam: "'Roboto', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'open-sans', name: 'Open Sans', fam: "'Open Sans Variable', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'noto-sans', name: 'Noto Sans', fam: "'Noto Sans Variable', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'pt-sans', name: 'PT Sans', fam: "'PT Sans', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'fira-sans', name: 'Fira Sans', fam: "'Fira Sans', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'rubik', name: 'Rubik', fam: "'Rubik Variable', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'golos', name: 'Golos Text', fam: "'Golos Text Variable', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'onest', name: 'Onest', fam: "'Onest Variable', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'nunito', name: 'Nunito Sans', fam: "'Nunito Sans Variable', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
  { id: 'segoe', name: 'Segoe UI (Windows)', fam: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif" },
];

export type FontCat = 'modern' | 'retro' | 'cyberpunk';
export const FONT_CATS: { id: FontCat; label: string }[] = [
  { id: 'modern', label: t('Современные') },
  { id: 'retro', label: t('Ретро') },
  { id: 'cyberpunk', label: t('Киберпанк') },
];

// the first four `fam` strings are kept exactly as before, so saved settings keep matching
export const FONTS: { id: string; name: string; fam: string; cat: FontCat; tag: string; cyr: boolean }[] = [
  { id: 'jetbrains', name: 'JetBrains Mono', fam: "'JetBrains Mono Variable', 'Cascadia Mono', Consolas, monospace", cat: 'modern', tag: t('Стандарт'), cyr: true },
  { id: 'ibm-plex', name: 'IBM Plex Mono', fam: "'IBM Plex Mono', 'Cascadia Mono', Consolas, monospace", cat: 'modern', tag: t('Индустриальный'), cyr: true },
  { id: 'cascadia', name: 'Cascadia Mono', fam: "'Cascadia Mono', Consolas, monospace", cat: 'modern', tag: 'Windows', cyr: true },
  { id: 'consolas', name: 'Consolas', fam: 'Consolas, monospace', cat: 'modern', tag: 'Windows', cyr: true },
  { id: 'fira', name: 'Fira Code', fam: `'Fira Code', ${TAIL}`, cat: 'modern', tag: t('Лигатуры'), cyr: true },
  { id: 'source-code', name: 'Source Code Pro', fam: `'Source Code Pro', ${TAIL}`, cat: 'modern', tag: t('Сбалансированный'), cyr: true },
  { id: 'victor', name: 'Victor Mono', fam: `'Victor Mono', ${TAIL}`, cat: 'modern', tag: t('Узкий'), cyr: true },
  { id: 'inconsolata', name: 'Inconsolata', fam: `'Inconsolata', ${TAIL}`, cat: 'modern', tag: t('Мягкий'), cyr: false },
  { id: 'space-mono', name: 'Space Mono', fam: `'Space Mono', ${TAIL}`, cat: 'modern', tag: t('Ретро-модерн'), cyr: false },
  { id: 'vt323', name: 'VT323 (CRT)', fam: `'VT323', ${TAIL}`, cat: 'retro', tag: t('ЭЛТ-терминал'), cyr: false },
  { id: 'silkscreen', name: 'Silkscreen', fam: `'Silkscreen', ${TAIL}`, cat: 'retro', tag: t('Пиксельный'), cyr: false },
  { id: 'courier-prime', name: 'Courier Prime', fam: `'Courier Prime', ${TAIL}`, cat: 'retro', tag: t('Классика'), cyr: false },
  { id: 'share-tech', name: 'Share Tech Mono', fam: `'Share Tech Mono', ${TAIL}`, cat: 'cyberpunk', tag: 'HUD', cyr: false },
  { id: 'syne-mono', name: 'Syne Mono', fam: `'Syne Mono', ${TAIL}`, cat: 'cyberpunk', tag: t('Авангард'), cyr: false },
];
