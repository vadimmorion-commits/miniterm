// Colour themes for the terminal (xterm.js ITheme incl. the 16 ANSI colours).
// The UI colours live in style.css as CSS variables under [data-theme="..."]; keep `background` here equal to --bg-terminal there.
import type { ITheme } from '@xterm/xterm';
import { t } from './i18n';

export type ThemeId = 'dark' | 'light' | 'hc';

export const THEME_LIST: { id: ThemeId; name: string; badge: string }[] = [
  { id: 'dark', name: 'Obsidian Slate', badge: t('Основная тёмная') },
  { id: 'light', name: 'Daylight Paper', badge: t('Дневная') },
  { id: 'hc', name: 'Carbon Contrast', badge: t('Высокий контраст') },
];

const XTERM: Record<ThemeId, ITheme> = {
  dark: {
    background: '#0e1015', foreground: '#dde2ec', cursor: '#5aa2ff', cursorAccent: '#0e1015',
    selectionBackground: 'rgba(76, 154, 255, 0.28)',
    black: '#232834', red: '#f47067', green: '#57ab5a', yellow: '#d4a72c',
    blue: '#539bf5', magenta: '#b083f0', cyan: '#39c5cf', white: '#cdd9e5',
    brightBlack: '#768390', brightRed: '#ff938a', brightGreen: '#6bc46d', brightYellow: '#e8c547',
    brightBlue: '#79b8ff', brightMagenta: '#dcbdfb', brightCyan: '#56d4dd', brightWhite: '#f0f6fc',
  },
  light: {
    background: '#fcfcfd', foreground: '#1f2328', cursor: '#0969da', cursorAccent: '#fcfcfd',
    selectionBackground: 'rgba(9, 105, 218, 0.2)',
    black: '#24292f', red: '#cf222e', green: '#1a7f37', yellow: '#9a6700',
    blue: '#0969da', magenta: '#8250df', cyan: '#0e7490', white: '#57606a',
    brightBlack: '#66707c', brightRed: '#a40e26', brightGreen: '#116329', brightYellow: '#7d4e00',
    brightBlue: '#0550ae', brightMagenta: '#6639ba', brightCyan: '#155e75', brightWhite: '#32383f',
  },
  hc: {
    background: '#000000', foreground: '#ffffff', cursor: '#ffd43b', cursorAccent: '#000000',
    selectionBackground: 'rgba(255, 212, 59, 0.3)',
    black: '#262b33', red: '#ff7b72', green: '#56d364', yellow: '#ffd43b',
    blue: '#58a6ff', magenta: '#d2a8ff', cyan: '#56d4dd', white: '#f0f6fc',
    brightBlack: '#9aa5b4', brightRed: '#ffa198', brightGreen: '#7ee787', brightYellow: '#ffe670',
    brightBlue: '#79c0ff', brightMagenta: '#e2c5ff', brightCyan: '#76e4f7', brightWhite: '#ffffff',
  },
};

export function isThemeId(v: unknown): v is ThemeId { return v === 'dark' || v === 'light' || v === 'hc'; }
export function xtermTheme(id: ThemeId): ITheme { return XTERM[id]; }
