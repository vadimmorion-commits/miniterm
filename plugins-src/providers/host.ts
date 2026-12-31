/** The part of the MiniTerm plugin API this plugin uses (the host passes it to mount()). */
export interface PluginApi {
  copy(text: string): void;
  invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  ui: {
    h: (tag: string, attrs?: Record<string, unknown>, ...kids: (Node | string | null | undefined)[]) => HTMLElement;
    btn: (label: string, onclick: () => void, title?: string) => HTMLButtonElement;
  };
  t(ru: string, vars?: Record<string, string | number>): string;
  tErr(msg: unknown): string;
  launch(o: { cwd?: string; command: string; env: { var: string; key_id: string; value?: string }[]; label: string; tag?: string }): Promise<void>;
  /** Restarts the shell of the tab launched with this tag, with new env and the command typed again. false: no such tab (closed). */
  relaunch(o: { cwd?: string; command: string; env: { var: string; key_id: string; value?: string }[]; label: string; tag: string }): Promise<boolean>;
}
