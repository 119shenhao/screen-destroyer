import { readdir, readFile, lstat } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'dist');
const allowed = new Set(['.html', '.js', '.css', '.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg', '.ico', '.mp3', '.ogg', '.wav', '.m4a', '.aac', '.woff', '.woff2', '.ttf', '.wasm']);
const forbidden = /^(docs?|src|tests?|scripts|tools|node_modules|readme|agents|changelog|requirements|license|package|tsconfig|vite\.config|wrangler)([.-]|$)/i;
const suspicious = /sourceMappingURL\s*=|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:ghp_|github_pat_|sk_live_|sk-proj-)[A-Za-z0-9_-]{16,}/;
let count = 0;
async function scan(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.name.startsWith('.') || forbidden.test(entry.name) || entry.isSymbolicLink()) throw new Error('Forbidden path: ' + path);
    if (entry.isDirectory()) { await scan(path); continue; }
    const ext = extname(entry.name).toLowerCase();
    if (!entry.isFile() || !allowed.has(ext)) throw new Error('Unapproved asset: ' + path);
    if (['.html', '.js', '.css', '.svg'].includes(ext) && suspicious.test(await readFile(path, 'utf8'))) throw new Error('Potential secret or source map: ' + path);
    count++;
  }
}
try {
  if (!(await lstat(root)).isDirectory() || !(await lstat(join(root, 'index.html'))).isFile()) throw new Error('Missing real dist/index.html');
  await scan(root);
  console.log('Release asset check passed (' + count + ' files).');
} catch (error) {
  console.error('Release blocked: ' + error.message);
  process.exitCode = 1;
}
