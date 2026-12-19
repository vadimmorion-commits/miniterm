// Colour themes: terminal palette (xterm.js ITheme incl. the 16 ANSI colours) and PSReadLine colours per theme.
// The UI colours live in style.css as CSS variables under [data-theme="..."]; keep `background` here equal to --bg-terminal there.
// The theme set comes from the AI Studio redesign (18 themes).
import type { ITheme } from '@xterm/xterm';
import { t } from './i18n';

export type ThemeId = 'dark' | 'light' | 'hc' | 'violet-dusk' | 'sky-dusk' | 'sage-dusk' | 'amber-dusk' | 'rose-dusk' | 'violet-pastel' | 'sky-pastel' | 'sage-pastel' | 'amber-pastel' | 'peach-pastel' | 'norton' | 'dos-amber' | 'dos-green' | 'cyberpunk' | 'holo-hud';
export type ThemeCat = 'core' | 'pastel-dark' | 'pastel-light' | 'retro' | 'cyberpunk';

export const THEME_CATS: { id: ThemeCat; label: string }[] = [
  { id: 'core', label: t('Базовые') },
  { id: 'pastel-dark', label: t('Пастель тёмные') },
  { id: 'pastel-light', label: t('Пастель светлые') },
  { id: 'retro', label: t('Ретро · NC / DOS') },
  { id: 'cyberpunk', label: t('Футуризм · Киберпанк') },
];

export interface PsColors { Command: string; Parameter: string; Operator: string; Variable: string; String: string; Number: string; Keyword: string; Type: string; Comment: string; Error: string; InlinePrediction: string }

export const THEME_LIST: { id: ThemeId; cat: ThemeCat; name: string; badge: string; font?: string }[] = [
  { id: 'dark', cat: 'core', name: 'Obsidian Slate', badge: t('По умолчанию') },
  { id: 'light', cat: 'core', name: 'Daylight Paper', badge: t('Дневная') },
  { id: 'hc', cat: 'core', name: 'Carbon Contrast', badge: t('WCAG AAA') },
  { id: 'violet-dusk', cat: 'pastel-dark', name: 'Lavender Dusk', badge: t('Фиолетовая') },
  { id: 'sky-dusk', cat: 'pastel-dark', name: 'Arctic Mist', badge: t('Сине-голубая') },
  { id: 'sage-dusk', cat: 'pastel-dark', name: 'Matcha Night', badge: t('Зелёная') },
  { id: 'amber-dusk', cat: 'pastel-dark', name: 'Roasted Terracotta', badge: t('Рыже-коричн.') },
  { id: 'rose-dusk', cat: 'pastel-dark', name: 'Nordic Plum', badge: t('Выбор редакции') },
  { id: 'violet-pastel', cat: 'pastel-light', name: 'Soft Lilac', badge: t('Фиолетовая') },
  { id: 'sky-pastel', cat: 'pastel-light', name: 'Glacier Sky', badge: t('Сине-голубая') },
  { id: 'sage-pastel', cat: 'pastel-light', name: 'Mint Paper', badge: t('Зелёная') },
  { id: 'amber-pastel', cat: 'pastel-light', name: 'Warm Latte', badge: t('Рыже-коричн.') },
  { id: 'peach-pastel', cat: 'pastel-light', name: 'Apricot Cream', badge: t('Выбор редакции') },
  { id: 'norton', cat: 'retro', name: 'Norton Commander', badge: t('NC 1995'), font: 'vt323' },
  { id: 'dos-amber', cat: 'retro', name: 'DOS Amber CRT', badge: t('MS-DOS'), font: 'vt323' },
  { id: 'dos-green', cat: 'retro', name: 'IBM 5151 Phosphor', badge: t('CRT P1'), font: 'silkscreen' },
  { id: 'cyberpunk', cat: 'cyberpunk', name: 'Night City 2099', badge: t('Киберпанк'), font: 'share-tech' },
  { id: 'holo-hud', cat: 'cyberpunk', name: 'Orbital HUD', badge: t('Sci-Fi HUD'), font: 'share-tech' },
];

const XTERM: Record<ThemeId, ITheme> = {
  'dark': {"background": "#0e1015", "foreground": "#dde2ec", "cursor": "#5aa2ff", "cursorAccent": "#0e1015", "selectionBackground": "rgba(76, 154, 255, 0.28)", "black": "#232834", "red": "#f47067", "green": "#57ab5a", "yellow": "#d4a72c", "blue": "#539bf5", "magenta": "#b083f0", "cyan": "#39c5cf", "white": "#cdd9e5", "brightBlack": "#768390", "brightRed": "#ff938a", "brightGreen": "#6bc46d", "brightYellow": "#e8c547", "brightBlue": "#79b8ff", "brightMagenta": "#dcbdfb", "brightCyan": "#56d4dd", "brightWhite": "#f0f6fc"},
  'light': {"background": "#fcfcfd", "foreground": "#1f2328", "cursor": "#0969da", "cursorAccent": "#fcfcfd", "selectionBackground": "rgba(9, 105, 218, 0.18)", "black": "#24292f", "red": "#cf222e", "green": "#1a7f37", "yellow": "#9a6700", "blue": "#0969da", "magenta": "#8250df", "cyan": "#0e7490", "white": "#57606a", "brightBlack": "#66707c", "brightRed": "#a40e26", "brightGreen": "#116329", "brightYellow": "#7d4e00", "brightBlue": "#0550ae", "brightMagenta": "#6639ba", "brightCyan": "#155e75", "brightWhite": "#32383f"},
  'hc': {"background": "#000000", "foreground": "#ffffff", "cursor": "#ffd43b", "cursorAccent": "#000000", "selectionBackground": "rgba(255, 212, 59, 0.28)", "black": "#262b33", "red": "#ff7b72", "green": "#56d364", "yellow": "#ffd43b", "blue": "#58a6ff", "magenta": "#d2a8ff", "cyan": "#56d4dd", "white": "#f0f6fc", "brightBlack": "#9aa5b4", "brightRed": "#ffa198", "brightGreen": "#7ee787", "brightYellow": "#ffe670", "brightBlue": "#79c0ff", "brightMagenta": "#e2c5ff", "brightCyan": "#76e4f7", "brightWhite": "#ffffff"},
  'violet-dusk': {"background": "#13111c", "foreground": "#e9e4f5", "cursor": "#c4b5fd", "cursorAccent": "#13111c", "selectionBackground": "rgba(184, 162, 248, 0.25)", "black": "#2a253a", "red": "#f28b9c", "green": "#86d9a8", "yellow": "#f0c674", "blue": "#98b4f8", "magenta": "#c4a6f7", "cyan": "#84d5df", "white": "#ddd6ee", "brightBlack": "#8d84ad", "brightRed": "#f7a8b6", "brightGreen": "#a3e6be", "brightYellow": "#f5d799", "brightBlue": "#b4c9fa", "brightMagenta": "#d9c6fa", "brightCyan": "#a2e3eb", "brightWhite": "#f5f2fc"},
  'sky-dusk': {"background": "#0e141c", "foreground": "#dfebf5", "cursor": "#88c8f7", "cursorAccent": "#0e141c", "selectionBackground": "rgba(127, 194, 245, 0.24)", "black": "#202c3b", "red": "#ef8a8b", "green": "#7dd3a8", "yellow": "#e8c47a", "blue": "#7fc2f5", "magenta": "#b8a5ee", "cyan": "#75d6d6", "white": "#cde0ef", "brightBlack": "#7a92a8", "brightRed": "#f5a8a9", "brightGreen": "#9ce0be", "brightYellow": "#f0d69c", "brightBlue": "#9fd4fa", "brightMagenta": "#cfc2f5", "brightCyan": "#96e3e3", "brightWhite": "#f0f7fc"},
  'sage-dusk': {"background": "#0e1511", "foreground": "#e0ebe4", "cursor": "#8cd1a4", "cursorAccent": "#0e1511", "selectionBackground": "rgba(140, 209, 164, 0.24)", "black": "#202b24", "red": "#ec8e8a", "green": "#8fd89e", "yellow": "#e5c678", "blue": "#8bb8e8", "magenta": "#c4a6db", "cyan": "#7ad1c1", "white": "#cde0d4", "brightBlack": "#7a9183", "brightRed": "#f4aba8", "brightGreen": "#aae3b6", "brightYellow": "#efd79a", "brightBlue": "#a6cbf0", "brightMagenta": "#d8c2e8", "brightCyan": "#98e0d2", "brightWhite": "#f0f7f3"},
  'amber-dusk': {"background": "#16110e", "foreground": "#efe4dc", "cursor": "#e5a377", "cursorAccent": "#16110e", "selectionBackground": "rgba(226, 157, 116, 0.25)", "black": "#2c221d", "red": "#eb857e", "green": "#98cfa0", "yellow": "#ecc272", "blue": "#92b4db", "magenta": "#cf9fc7", "cyan": "#84c9c3", "white": "#e3d5cc", "brightBlack": "#998274", "brightRed": "#f2a49f", "brightGreen": "#b1deb7", "brightYellow": "#f2d496", "brightBlue": "#aec9e8", "brightMagenta": "#e0b9d9", "brightCyan": "#a2dbd6", "brightWhite": "#faf4f0"},
  'rose-dusk': {"background": "#151016", "foreground": "#efe4ed", "cursor": "#e69db8", "cursorAccent": "#151016", "selectionBackground": "rgba(229, 153, 178, 0.25)", "black": "#2b222d", "red": "#f0828b", "green": "#8ed1a8", "yellow": "#ecc581", "blue": "#9cb5e6", "magenta": "#d4a3de", "cyan": "#88cfd1", "white": "#e3d5e0", "brightBlack": "#968092", "brightRed": "#f5a2a9", "brightGreen": "#a8e0be", "brightYellow": "#f2d6a2", "brightBlue": "#b8caec", "brightMagenta": "#e3bfe8", "brightCyan": "#a6e0e2", "brightWhite": "#faf2f8"},
  'violet-pastel': {"background": "#faf7fe", "foreground": "#221a35", "cursor": "#6e49c9", "cursorAccent": "#faf7fe", "selectionBackground": "rgba(110, 73, 201, 0.18)", "black": "#2c2342", "red": "#c4274c", "green": "#1e7b49", "yellow": "#9c6108", "blue": "#395ec4", "magenta": "#7c3aed", "cyan": "#0f7688", "white": "#574c70", "brightBlack": "#70658a", "brightRed": "#a31b3b", "brightGreen": "#166139", "brightYellow": "#7d4c04", "brightBlue": "#2a4aa6", "brightMagenta": "#6227c7", "brightCyan": "#0b5c6b", "brightWhite": "#181226"},
  'sky-pastel': {"background": "#f7fbfe", "foreground": "#152333", "cursor": "#146cb5", "cursorAccent": "#f7fbfe", "selectionBackground": "rgba(20, 108, 181, 0.18)", "black": "#1c2c3d", "red": "#c22f3c", "green": "#197952", "yellow": "#946109", "blue": "#146cb5", "magenta": "#7048bf", "cyan": "#0d7485", "white": "#495f75", "brightBlack": "#60778f", "brightRed": "#9e1f2b", "brightGreen": "#115e3e", "brightYellow": "#754b04", "brightBlue": "#0e5694", "brightMagenta": "#5733a1", "brightCyan": "#085966", "brightWhite": "#0f1a26"},
  'sage-pastel': {"background": "#f7fbf9", "foreground": "#15261c", "cursor": "#1d7548", "cursorAccent": "#f7fbf9", "selectionBackground": "rgba(29, 117, 72, 0.18)", "black": "#1e3026", "red": "#bd3038", "green": "#1a7a44", "yellow": "#91620a", "blue": "#1f64a8", "magenta": "#7448b5", "cyan": "#0f7370", "white": "#496152", "brightBlack": "#607869", "brightRed": "#9c2027", "brightGreen": "#135e34", "brightYellow": "#734c05", "brightBlue": "#174e87", "brightMagenta": "#5a3394", "brightCyan": "#095754", "brightWhite": "#0f1c14"},
  'amber-pastel': {"background": "#fdf9f5", "foreground": "#2b1d14", "cursor": "#b35325", "cursorAccent": "#fdf9f5", "selectionBackground": "rgba(179, 83, 37, 0.18)", "black": "#38271d", "red": "#bd2d35", "green": "#247344", "yellow": "#995c06", "blue": "#26619c", "magenta": "#82469e", "cyan": "#136e73", "white": "#614b3e", "brightBlack": "#7d6658", "brightRed": "#9c1e25", "brightGreen": "#195732", "brightYellow": "#784603", "brightBlue": "#1c4b7a", "brightMagenta": "#673280", "brightCyan": "#0c5459", "brightWhite": "#1f130c"},
  'peach-pastel': {"background": "#fefaf7", "foreground": "#2e1d19", "cursor": "#c24a38", "cursorAccent": "#fefaf7", "selectionBackground": "rgba(194, 74, 56, 0.18)", "black": "#3a2621", "red": "#ba273c", "green": "#217549", "yellow": "#9e5d09", "blue": "#295fa1", "magenta": "#8c3f94", "cyan": "#126e78", "white": "#634942", "brightBlack": "#80645c", "brightRed": "#961a2c", "brightGreen": "#175936", "brightYellow": "#7d4804", "brightBlue": "#1e4a82", "brightMagenta": "#6e2d75", "brightCyan": "#0b535c", "brightWhite": "#1f120f"},
  'norton': {"background": "#000084", "foreground": "#ffffff", "cursor": "#ffff55", "cursorAccent": "#000084", "selectionBackground": "rgba(0, 170, 170, 0.5)", "black": "#000048", "red": "#ff5555", "green": "#55ff55", "yellow": "#ffff55", "blue": "#55aaff", "magenta": "#ff55ff", "cyan": "#55ffff", "white": "#dddddd", "brightBlack": "#88a8d8", "brightRed": "#ff8888", "brightGreen": "#88ff88", "brightYellow": "#ffff88", "brightBlue": "#88ccff", "brightMagenta": "#ff88ff", "brightCyan": "#88ffff", "brightWhite": "#ffffff"},
  'dos-amber': {"background": "#080501", "foreground": "#ffb000", "cursor": "#ffd257", "cursorAccent": "#080501", "selectionBackground": "rgba(255, 176, 0, 0.28)", "black": "#241806", "red": "#ff6f3c", "green": "#e6b830", "yellow": "#ffd257", "blue": "#d4882a", "magenta": "#e68a4c", "cyan": "#f0b865", "white": "#ffcf70", "brightBlack": "#9c6e24", "brightRed": "#ff8f66", "brightGreen": "#ffe070", "brightYellow": "#ffea99", "brightBlue": "#f0aa4d", "brightMagenta": "#f5aa78", "brightCyan": "#ffd28c", "brightWhite": "#fff0c2"},
  'dos-green': {"background": "#030804", "foreground": "#44f26e", "cursor": "#70ff93", "cursorAccent": "#030804", "selectionBackground": "rgba(68, 242, 110, 0.25)", "black": "#0e2412", "red": "#ff7766", "green": "#44f26e", "yellow": "#b8f266", "blue": "#3ad99c", "magenta": "#7be09f", "cyan": "#52f0c8", "white": "#9cf7b1", "brightBlack": "#2b8a42", "brightRed": "#ff9a8d", "brightGreen": "#75ff96", "brightYellow": "#d4ff8a", "brightBlue": "#6bf0bd", "brightMagenta": "#a2f5c0", "brightCyan": "#80fae0", "brightWhite": "#d4ffde"},
  'cyberpunk': {"background": "#060710", "foreground": "#e8f4ff", "cursor": "#fcee09", "cursorAccent": "#060710", "selectionBackground": "rgba(255, 42, 133, 0.28)", "black": "#161933", "red": "#ff2a85", "green": "#39ff9c", "yellow": "#fcee09", "blue": "#3d8bff", "magenta": "#c954ff", "cyan": "#00f0ff", "white": "#d2def5", "brightBlack": "#6c79ab", "brightRed": "#ff6ba8", "brightGreen": "#75ffba", "brightYellow": "#fff566", "brightBlue": "#70abff", "brightMagenta": "#de8cff", "brightCyan": "#6bf6ff", "brightWhite": "#ffffff"},
  'holo-hud': {"background": "#060c12", "foreground": "#dff3fa", "cursor": "#2ee6d6", "cursorAccent": "#060c12", "selectionBackground": "rgba(46, 230, 214, 0.24)", "black": "#122230", "red": "#ff6b7a", "green": "#4ae39e", "yellow": "#f5b841", "blue": "#4ca6ff", "magenta": "#9f8cff", "cyan": "#2ee6d6", "white": "#cde4f0", "brightBlack": "#668ca6", "brightRed": "#ff949f", "brightGreen": "#75edb6", "brightYellow": "#f7cb72", "brightBlue": "#7abfff", "brightMagenta": "#bdb0ff", "brightCyan": "#6bf0e4", "brightWhite": "#f2fbff"},
};

const PS: Record<ThemeId, PsColors> = {
  'dark': {"Command": "#79b8ff", "Parameter": "#9aa3b5", "Operator": "#b083f0", "Variable": "#39c5cf", "String": "#6bc46d", "Number": "#e8c547", "Keyword": "#f47067", "Type": "#d4a72c", "Comment": "#768390", "Error": "#ff938a", "InlinePrediction": "#5b6576"},
  'light': {"Command": "#0969da", "Parameter": "#4b5565", "Operator": "#8250df", "Variable": "#0e7490", "String": "#1a7f37", "Number": "#9a6700", "Keyword": "#cf222e", "Type": "#7d4e00", "Comment": "#66707c", "Error": "#a40e26", "InlinePrediction": "#8c959f"},
  'hc': {"Command": "#79c0ff", "Parameter": "#d5dce8", "Operator": "#e2c5ff", "Variable": "#76e4f7", "String": "#7ee787", "Number": "#ffe670", "Keyword": "#ff7b72", "Type": "#ffd43b", "Comment": "#9aa5b4", "Error": "#ffa198", "InlinePrediction": "#7e8999"},
  'violet-dusk': {"Command": "#b4c9fa", "Parameter": "#b6aed1", "Operator": "#c4a6f7", "Variable": "#84d5df", "String": "#a3e6be", "Number": "#f5d799", "Keyword": "#f28b9c", "Type": "#f0c674", "Comment": "#8d84ad", "Error": "#f7a8b6", "InlinePrediction": "#696187"},
  'sky-dusk': {"Command": "#9fd4fa", "Parameter": "#9db5cb", "Operator": "#b8a5ee", "Variable": "#75d6d6", "String": "#9ce0be", "Number": "#f0d69c", "Keyword": "#ef8a8b", "Type": "#e8c47a", "Comment": "#7a92a8", "Error": "#f5a8a9", "InlinePrediction": "#586d82"},
  'sage-dusk': {"Command": "#aae3b6", "Parameter": "#9db5a7", "Operator": "#c4a6db", "Variable": "#7ad1c1", "String": "#e5c678", "Number": "#a6cbf0", "Keyword": "#ec8e8a", "Type": "#efd79a", "Comment": "#7a9183", "Error": "#f4aba8", "InlinePrediction": "#586b5f"},
  'amber-dusk': {"Command": "#e5a377", "Parameter": "#bfa99b", "Operator": "#cf9fc7", "Variable": "#84c9c3", "String": "#98cfa0", "Number": "#ecc272", "Keyword": "#eb857e", "Type": "#f2d496", "Comment": "#998274", "Error": "#f2a49f", "InlinePrediction": "#736054"},
  'rose-dusk': {"Command": "#e599b2", "Parameter": "#bda9ba", "Operator": "#d4a3de", "Variable": "#88cfd1", "String": "#8ed1a8", "Number": "#ecc581", "Keyword": "#f0828b", "Type": "#f2d6a2", "Comment": "#968092", "Error": "#f5a2a9", "InlinePrediction": "#705e6d"},
  'violet-pastel': {"Command": "#6e49c9", "Parameter": "#53476e", "Operator": "#7c3aed", "Variable": "#0f7688", "String": "#1e7b49", "Number": "#9c6108", "Keyword": "#c4274c", "Type": "#7d4c04", "Comment": "#70658a", "Error": "#a31b3b", "InlinePrediction": "#9c91b3"},
  'sky-pastel': {"Command": "#146cb5", "Parameter": "#425970", "Operator": "#7048bf", "Variable": "#0d7485", "String": "#197952", "Number": "#946109", "Keyword": "#c22f3c", "Type": "#754b04", "Comment": "#60778f", "Error": "#9e1f2b", "InlinePrediction": "#8da3b8"},
  'sage-pastel': {"Command": "#1d7548", "Parameter": "#425b4c", "Operator": "#7448b5", "Variable": "#0f7370", "String": "#1f64a8", "Number": "#91620a", "Keyword": "#bd3038", "Type": "#734c05", "Comment": "#607869", "Error": "#9c2027", "InlinePrediction": "#8ba394"},
  'amber-pastel': {"Command": "#b35325", "Parameter": "#634b3d", "Operator": "#82469e", "Variable": "#136e73", "String": "#247344", "Number": "#995c06", "Keyword": "#bd2d35", "Type": "#784603", "Comment": "#7d6658", "Error": "#9c1e25", "InlinePrediction": "#a69083"},
  'peach-pastel': {"Command": "#c24a38", "Parameter": "#694b44", "Operator": "#8c3f94", "Variable": "#126e78", "String": "#217549", "Number": "#9e5d09", "Keyword": "#ba273c", "Type": "#7d4804", "Comment": "#80645c", "Error": "#961a2c", "InlinePrediction": "#ab8f87"},
  'norton': {"Command": "#ffff55", "Parameter": "#55ffff", "Operator": "#ffffff", "Variable": "#55ff55", "String": "#88ffff", "Number": "#ff88ff", "Keyword": "#ff8888", "Type": "#ffff88", "Comment": "#88a8d8", "Error": "#ff5555", "InlinePrediction": "#5588bb"},
  'dos-amber': {"Command": "#ffd257", "Parameter": "#d48d1a", "Operator": "#ff8f66", "Variable": "#f0b865", "String": "#ffea99", "Number": "#ffb000", "Keyword": "#ff6f3c", "Type": "#ffe070", "Comment": "#9c6e24", "Error": "#ff8f66", "InlinePrediction": "#6e4d17"},
  'dos-green': {"Command": "#75ff96", "Parameter": "#32bd54", "Operator": "#52f0c8", "Variable": "#6bf0bd", "String": "#b8f266", "Number": "#d4ff8a", "Keyword": "#ff7766", "Type": "#a2f5c0", "Comment": "#2b8a42", "Error": "#ff9a8d", "InlinePrediction": "#1c5c2b"},
  'cyberpunk': {"Command": "#00f0ff", "Parameter": "#9aa8d6", "Operator": "#ff2a85", "Variable": "#c954ff", "String": "#39ff9c", "Number": "#fcee09", "Keyword": "#ff6ba8", "Type": "#fff566", "Comment": "#6c79ab", "Error": "#ff2a85", "InlinePrediction": "#4f5a85"},
  'holo-hud': {"Command": "#2ee6d6", "Parameter": "#8ab3cc", "Operator": "#9f8cff", "Variable": "#4ca6ff", "String": "#4ae39e", "Number": "#f5b841", "Keyword": "#ff6b7a", "Type": "#f7cb72", "Comment": "#668ca6", "Error": "#ff949f", "InlinePrediction": "#476880"},
};

/** The colour that identifies a theme (the UI accent from style.css; Norton Commander is known by its blue). */
const MAIN: Record<ThemeId, string> = {
  'dark': '#4c9aff',
  'light': '#0969da',
  'hc': '#4db2ff',
  'violet-dusk': '#b8a2f8',
  'sky-dusk': '#7fc2f5',
  'sage-dusk': '#8cd1a4',
  'amber-dusk': '#e29d74',
  'rose-dusk': '#e599b2',
  'violet-pastel': '#6e49c9',
  'sky-pastel': '#146cb5',
  'sage-pastel': '#1d7548',
  'amber-pastel': '#b35325',
  'peach-pastel': '#c24a38',
  'norton': '#0000aa',
  'dos-amber': '#ffb000',
  'dos-green': '#44f26e',
  'cyberpunk': '#00f0ff',
  'holo-hud': '#2ee6d6',
};
/** Swatch colour: the accent, shifted so that the swatch looks like the theme: light pastel themes are softened towards white,
 *  dark pastel themes (whose accents are light) are deepened towards black, so a dark theme does not get a light swatch. */
export function themeAccent(id: ThemeId): string { return MAIN[id]; }
export function themeMainColor(id: ThemeId): string {
  const c = MAIN[id];
  const cat = THEME_LIST.find(x => x.id === id)?.cat;
  const [k, to] = cat === 'pastel-light' ? [0.4, 255] : cat === 'pastel-dark' ? [0.55, 0] : [1, 0];
  if (k === 1) return c;
  const h = [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * k + to * (1 - k)).toString(16).padStart(2, '0'));
  return '#' + h.join('');
}

export function isThemeId(v: unknown): v is ThemeId { return typeof v === 'string' && Object.prototype.hasOwnProperty.call(XTERM, v); }
export function xtermTheme(id: ThemeId): ITheme { return XTERM[id]; }

/** PowerShell profile lines that make PSReadLine syntax colours match the theme. */
export function psReadLineScript(id: ThemeId, bg?: string): string {
  const c = PS[id];
  const name = THEME_LIST.find(x => x.id === id)?.name ?? id;
  const rows = (Object.keys(c) as (keyof PsColors)[]).map(k => `  ${k.padEnd(16)} = '${c[k]}'`).join('\n');
  // COLORFGBG ("foreground;background" ANSI indexes) tells programs started from this shell, e.g. Claude Code, whether the terminal is light
  const hex = String(bg ?? XTERM[id].background ?? '#000000').replace('#', '');
  const lum = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) || 0).reduce((a, v, i) => a + v * [0.299, 0.587, 0.114][i], 0);
  const fgbg = lum > 140 ? '0;15' : '15;0';
  return `# MiniTerm theme: ${name} (applied automatically, do not edit)\nSet-PSReadLineOption -Colors @{\n${rows}\n}\n$env:COLORFGBG = '${fgbg}'\n`;
}
