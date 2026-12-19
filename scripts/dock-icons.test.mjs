import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root));
const html=read('index.html').toString(),css=read('src/style.css').toString(),base='src/assets/icons/';
test('each dock artwork button has exactly one independent matching image',()=>{
 const nav=html.split('<nav id="tool-menu">')[1].split('<div id="settings-panel"')[0];
 const buttons=[...nav.matchAll(/<(?:button|a)\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:button|a)>/g)];
 const ids=buttons.map(m=>m[1]);
 for(const id of ["hammer","smg","drill","saw","bomb","tesla","laser","flamethrower","freeze","acid","shotgun","bugs","repair","photo","settings","discord"])assert(ids.includes(id),'missing '+id);
 assert.equal(new Set(ids).size,ids.length);
 for(const [,id,body] of buttons){
  assert.match(id,/^[a-z][a-z0-9-]*$/);
  const imgs=[...body.matchAll(/<img\b[^>]*\bsrc="([^"]+)"[^>]*>/g)];
  assert.equal(imgs.length,1,id);assert.equal(imgs[0][1],'/'+base+id+'.webp');
  assert(body.includes('data-i18n='),'localized label '+id);
 }
 assert.deepEqual(readdirSync(new URL(base,root)).sort(),ids.map(id=>id+'.webp').sort());
 assert(!existsSync(new URL('src/assets/dock-icons.webp',root)));
 assert(!existsSync(new URL('src/assets/dock-cockroach.webp',root)));
 assert(!/dock-icons\.webp|dock-cockroach\.webp|--dock-scale/.test(css));
});
test('every menu icon is a 256 square WebP with alpha',()=>{
 for(const name of readdirSync(new URL(base,root))){
  const b=read(base+name);
  assert.equal(b.toString('ascii',0,4),'RIFF',name);
  assert.equal(b.toString('ascii',8,12),'WEBP',name);
  assert.equal(b.toString('ascii',12,16),'VP8X',name);
  assert(b[20]&0x10,'alpha flag '+name);
  assert.equal(b.readUIntLE(24,3)+1,256,name);
  assert.equal(b.readUIntLE(27,3)+1,256,name);
 }
});

test('approved weapon order and independent free default configuration',()=>{
 const row=html.split('<div class="weapon-row">')[1].split('</div>')[0];
 const buttons=[...row.matchAll(/<button\b[^>]*\bid="([^"]+)"[^>]*\baria-pressed="([^"]+)"/g)];
 assert.deepEqual(buttons.map(m=>m[1]),['smg','hammer','bomb','saw','flamethrower','drill','tesla','laser','freeze','acid','shotgun']);
 assert(buttons.every(m=>m[2]==='false'),'runtime default owns selection');
 const config=JSON.parse(read('src/default-weapon.json').toString());
 assert.deepEqual(Object.keys(config),['defaultWeapon']);
 assert(['smg','hammer'].includes(config.defaultWeapon),'default must be a free attack weapon');
});
