import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const checker = fileURLToPath(new URL('./check-dist.mjs', import.meta.url));
for (const [name, path, content] of [
  ['valid assets', 'assets/app.js', 'console.log(1)'],
  ['internal document', 'docs/notes.md', 'internal'],
  ['TypeScript source', 'main.ts', 'export {}'],
  ['source map', 'app.js.map', '{}'],
  ['inline source map', 'app.js', '//# sourceMappingURL=data:abc'],
  ['private key marker', 'app.js', '-----BEGIN PRIVATE KEY-----'],
  ['hidden file', '.env', 'SECRET=example'],
  ['symbolic link', 'link.js', null],
]) {
  test(name, async () => {
    const root = await mkdtemp(join(tmpdir(), 'sd-dist-'));
    try {
      await writeFile(join(root, 'index.html'), '<html></html>');
      const dest = join(root, path);
      await mkdir(join(dest, '..'), { recursive: true });
      if (content === null) await symlink(join(root, 'index.html'), dest);
      else await writeFile(dest, content);
      const result = spawnSync(process.execPath, [checker, root], { encoding: 'utf8' });
      assert.equal(result.status, name === 'valid assets' ? 0 : 1, result.stdout + result.stderr);
    } finally { await rm(root, { recursive: true, force: true }); }
  });
}
