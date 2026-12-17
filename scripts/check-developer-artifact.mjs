import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
const preview=process.argv.includes('--preview');
async function scan(dir){const contents=[];for(const f of await readdir(dir,{withFileTypes:true})){const p=join(dir,f.name);if(f.isDirectory())contents.push(...await scan(p));else if(/\.(?:js|html)$/.test(f.name))contents.push(await readFile(p,'utf8'));}return contents;}
const bundle=(await scan('dist')).join('\n');
for(const marker of ['developer-panel','developer-unlock-all','developer-reset-unlocks','developer-ad-cooldown-bypass','developer-round-complete','developer-performance','performance-hud'])assert.equal(bundle.includes(marker),preview,'Unexpected developer UI marker: '+marker);
assert.equal(bundle.includes('developer-coverage-experiment'),false,'Old coverage switch must be removed');
assert.equal(bundle.includes('developer-clip-experiment'),false,'Old clipping switch must be removed');
assert.equal(bundle.includes('Infinite loop protection: sweep event budget'),true,'Bounded engine required in every game artifact');
console.log(preview?'Developer preview artifact verified':'Official artifact excludes developer panel');
