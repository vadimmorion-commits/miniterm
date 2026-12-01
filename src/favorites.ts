// Favourite commands: saved from the history search, grouped in folders (like browser bookmarks), each with a short caption.
import { invoke } from '@tauri-apps/api/core';

export interface Fav { id: string; cmd: string; title: string; folder: string }

export const favs = { list: [] as Fav[] };
const NAME = 'favorites.json';
export const DEFAULT_FOLDER = 'Общее';

export async function loadFavs(): Promise<void> {
  try {
    const t = await invoke<string>('store_read', { name: NAME });
    const v = t ? JSON.parse(t) : null;
    favs.list = Array.isArray(v?.items) ? v.items : [];
  } catch { favs.list = []; }
}

export function saveFavs(): Promise<unknown> {
  return invoke('store_write', { name: NAME, text: JSON.stringify({ items: favs.list }, null, 2) });
}

export const findFav = (cmd: string): Fav | undefined => favs.list.find(f => f.cmd === cmd);

export function folderNames(): string[] {
  return [...new Set(favs.list.map(f => f.folder))].sort((a, b) => a.localeCompare(b, 'ru'));
}

export function upsertFav(f: Fav) {
  const i = favs.list.findIndex(x => x.id === f.id);
  if (i >= 0) favs.list[i] = f; else favs.list.push(f);
}

export function removeFav(id: string) { favs.list = favs.list.filter(f => f.id !== id); }
