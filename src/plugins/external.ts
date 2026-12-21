import { invoke } from '@tauri-apps/api/core';
import { addStrings, t } from '../i18n';
import { isDecorPack, registerDecorPack } from '../decor';
import type { ExternalPlugin, Plugin } from './types';

/** Plugins that live outside the app: every `*.js` in the `plugins` folder of the data folder is an ES module
 *  whose default export is a plugin ({ id, title, icon, mount(root, api), strings?, css? }). A broken file is skipped. */
export async function loadExternalPlugins(known: Plugin[], sigs?: Map<string, string>): Promise<Plugin[]> {
  let files: [string, string][] = [];
  try { files = await invoke<[string, string][]>('plugins_read'); } catch { return []; }
  const out: Plugin[] = [];
  for (const [name, src] of files) {
    let url = '';
    try {
      url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const mod = await import(/* @vite-ignore */ url) as { default?: ExternalPlugin };
      const p = mod.default;
      if (isDecorPack(p)) { if (p.strings) addStrings(p.strings); registerDecorPack(p); continue; } // a holiday pack, not a tool
      if (!p || typeof p.id !== 'string' || typeof p.title !== 'string' || typeof p.mount !== 'function') throw new Error('not a plugin');
      if (known.some(k => k.id === p.id) || out.some(k => k.id === p.id)) throw new Error('duplicate id ' + p.id);
      if (p.strings) addStrings(p.strings);
      if (p.css) { const st = document.createElement('style'); st.dataset.plugin = p.id; st.textContent = p.css; document.head.append(st); }
      out.push({ ...p, title: t(p.title), icon: p.icon || 'package' });
      sigs?.set(p.id, src.length + ':' + src.slice(0, 64) + src.slice(-64));
    } catch (e) {
      console.warn(`[plugin] ${name} skipped:`, e);
    } finally { if (url) URL.revokeObjectURL(url); }
  }
  return out;
}
