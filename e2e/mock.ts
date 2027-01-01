import type { Page } from '@playwright/test';

/** Подмена Tauri: invoke/listen живут в странице, состояние (store_*) — в sessionStorage, чтобы переживало reload. */
const INIT = () => {
  const w = window as any;
  const cbs = new Map<number, (e: unknown) => void>();
  const listeners: { id: number; event: string; handler: number }[] = [];
  let cbSeq = 1, lisSeq = 1, ptySeq = 100;
  const calls: { cmd: string; args: any }[] = [];
  const store = (): Record<string, string> => JSON.parse(sessionStorage.getItem('mt-store') || '{}');
  const setStore = (s: Record<string, string>) => sessionStorage.setItem('mt-store', JSON.stringify(s));
  const overrides: Record<string, (a: any) => unknown> = {};
  const answer = (cmd: string, a: any): unknown => {
    if (overrides[cmd]) return overrides[cmd](a);
    switch (cmd) {
      case 'plugin:event|listen': { const id = lisSeq++; listeners.push({ id, event: a.event, handler: a.handler }); return id; }
      case 'plugin:event|unlisten': { const i = listeners.findIndex(l => l.id === a.eventId); if (i >= 0) listeners.splice(i, 1); return null; }
      case 'plugin:event|emit': return null;
      case 'store_read': return store()[a.name] ?? null;
      case 'store_write': { const s = store(); s[a.name] = a.text ?? a.data; setStore(s); return null; }
      case 'pty_spawn': return ptySeq++;
      case 'shells_list': return [{ id: 'cmd', name: 'cmd' }, { id: 'gitbash', name: 'Git Bash' }];
      case 'app_info': return { version: '0.0.0-e2e', dev: true, data_dir: 'C:\\e2e' };
      case 'plugins_read': return [];
      case 'list_dir': case 'list_dir_meta': case 'search_paths': case 'read_history': case 'plugins_dir': return cmd === 'plugins_dir' ? 'C:\\e2e\\plugins' : [];
      case 'git_branch': return null;
      case 'layout_list': return ['en', 'ru', 'uk'];
      case 'db_cred_has': return false;
      default: return null;
    }
  };
  w.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
    transformCallback(cb: (e: unknown) => void) { const id = cbSeq++; cbs.set(id, cb); return id; },
    unregisterCallback(id: number) { cbs.delete(id); },
    convertFileSrc: (p: string) => p,
    async invoke(cmd: string, args: any) { calls.push({ cmd, args }); return answer(cmd, args ?? {}); },
  };
  w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  w.__mt = {
    calls,
    override(cmd: string, fn: (a: any) => unknown) { overrides[cmd] = fn; },
    emit(event: string, payload: unknown) { for (const l of listeners.filter(x => x.event === event)) cbs.get(l.handler)?.({ event, id: l.id, payload }); },
    count: (cmd: string) => calls.filter(c => c.cmd === cmd).length,
    last: (cmd: string) => [...calls].reverse().find(c => c.cmd === cmd)?.args,
  };
};

export async function openApp(page: Page, opts: { seed?: Record<string, string>; ui?: Record<string, unknown>; layout?: unknown } = {}) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(INIT);
  if (opts.seed) await page.addInitScript(s => { const o = JSON.parse(sessionStorage.getItem('mt-store') || '{}'); Object.assign(o, s); sessionStorage.setItem('mt-store', JSON.stringify(o)); }, opts.seed);
  if (opts.ui) await page.addInitScript(u => { if (!localStorage.getItem('miniterm.ui.v1')) localStorage.setItem('miniterm.ui.v1', JSON.stringify(u)); }, opts.ui);
  if (opts.layout) await page.addInitScript(l => { if (!localStorage.getItem('miniterm.layout.v1')) localStorage.setItem('miniterm.layout.v1', JSON.stringify(l)); }, opts.layout);
  await page.goto('/');
  await page.waitForSelector('.xterm', { timeout: 15_000 });
  return errors;
}
