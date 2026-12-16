export interface PluginApi {
  /** Text currently selected in the active terminal pane. */
  getSelection(): string;
  copy(text: string): void;
  invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  /** Small helpers so an external plugin file needs no imports: build elements, a button. */
  ui: { h: (tag: string, attrs?: Record<string, unknown>, ...kids: (Node | string | null | undefined)[]) => HTMLElement; btn: (label: string, onclick: () => void, title?: string) => HTMLButtonElement };
  /** Translate a Russian source text (the plugin's own `strings` are added to the dictionary). */
  t(ru: string, vars?: Record<string, string | number>): string;
  /** Translate a message that came from the Rust side. */
  tErr(msg: unknown): string;
  /** A section in the left sidebar, below the chat tabs; shown only while this tool is open. */
  sidebar?(): HTMLElement;
}

export interface PluginHandle {
  /** Called when a file is opened in this tool from the explorer. */
  open?(path: string): void;
  /** Asked before the app closes; resolve false to cancel the close (unsaved work). */
  beforeClose?(): Promise<boolean>;
}

/** A plugin loaded from a file in the plugins folder exports one of these as `default`. */
export interface ExternalPlugin extends Plugin {
  /** Translations for the plugin's own texts: key = the Russian text. */
  strings?: Record<string, { uk: string; en: string }>;
  /** Styles of the plugin; added to the page when it is loaded. */
  css?: string;
}

export interface Plugin {
  id: string;
  title: string;
  icon: string;
  /** File extensions (lowercase, no dot) this plugin opens from the explorer. */
  exts?: string[];
  mount(root: HTMLElement, api: PluginApi): PluginHandle | void;
}
