// Rebuilds plugins/index.json (the catalogue the app's "Download" button reads) from the pack files in plugins/decor.
// Run after adding or changing a pack:  node scripts/plugins-index.mjs
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'plugins');
const dir = path.join(root, 'decor');
const out = [];
for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort()) {
  const p = (await import(pathToFileURL(path.join(dir, file)).href)).default;
  if (!p || p.kind !== 'decor' || !p.id || !p.title || !Array.isArray(p.items)) { console.error('skipped (not a decor pack):', file); continue; }
  const tr = p.strings?.[p.title] ?? {};
  // SHA-256 of the file with LF line ends (git may check it out with CRLF): the app compares it with the downloaded text
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n')).digest('hex');
  out.push({ file, sha256, kind: 'decor', id: p.id, title: p.title, uk: tr.uk ?? p.title, en: tr.en ?? p.title, holiday: !!p.dates, dates: p.dates ?? null });
}
// holidays first, then by title
out.sort((a, b) => Number(b.holiday) - Number(a.holiday) || a.title.localeCompare(b.title, 'ru'));
fs.writeFileSync(path.join(root, 'index.json'), JSON.stringify({ version: 1, plugins: out }, null, 2) + '\n');
console.log(`plugins/index.json: ${out.length} plugins`);
