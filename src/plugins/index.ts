import type { Plugin, PluginHandle } from './types';
import { jsonViewer } from './json';
import { jsonDiff } from './jsondiff';
import { parquetViewer } from './parquet';
import { timeTool } from './time';
import { t } from '../i18n';

const httpTool: Plugin = {
  id: 'http',
  title: 'HTTP',
  icon: 'globe',
  mount(root, api) {
    root.textContent = t('Загрузка…');
    void import('./http').then(m => { root.textContent = ''; m.mountHttp(root, api); });
  },
};

const dbTool: Plugin = {
  id: 'db',
  title: t('БД'),
  icon: 'database',
  exts: ['sqlite', 'sqlite3', 'db3'],
  mount(root, api) {
    root.textContent = t('Загрузка…');
    let handle: PluginHandle | void;
    const pending: string[] = [];
    void import('./db').then(m => { root.textContent = ''; handle = m.mountDb(root, api); for (const p of pending) handle.open?.(p); });
    return { open: (p: string) => { if (handle) handle.open?.(p); else pending.push(p); } };
  },
};

/** Register new tools here. */
export const plugins: Plugin[] = [jsonViewer, jsonDiff, parquetViewer, timeTool, httpTool, dbTool];
export type { Plugin, PluginApi, PluginHandle } from './types';
