// Read-only store preparation. No account access or publishing.
import {readFileSync} from 'node:fs';
import {ui} from '../src/locales/ui.ts';
import {catalog} from '../src/economy/core.ts';
import assert from 'node:assert/strict';

export function listing(){
 const rows=readFileSync(new URL('../docs/MONETIZATION.md',import.meta.url),'utf8')
  .split('\n').filter(l=>l.startsWith('|')).map(l=>l.split('|').slice(1,-1).map(s=>s.trim()));
 const packs=catalog().packs;
 const names=rows.filter(r=>r.length===6&&r.slice(2).every(c=>c.includes(' / ')));
 assert.deepEqual(names.map(r=>r[0]).sort(),Object.keys(ui).sort());
 assert.equal(new Set(names.map(r=>r[1])).size,30);
 return packs.flatMap(({productId,coins})=>{
   const found=rows.filter(r=>r[3]===productId);
   assert.equal(found.length,1);
   const [key,,reference,,amount,usTarget]=found[0];
   assert.equal(Number(amount),coins);
   const col=rows.find(r=>r[0]==='游戏 locale').indexOf(found[0][1]);
   assert(col>=2 && productId.endsWith('.'+key));
   return names.map(r=>{
     const [name,description,...more]=r[col].split(' / ');
     assert(!more.length&&[...name].length>=2&&[...name].length<=30);
     assert(description&&[...description].length<=45&&!/\p{N}|\p{Sc}/u.test(name+description));
     return {productId,reference,type:'CONSUMABLE',locale:r[0],proposedAppleLocale:r[1],name,description,coins,usTarget};
   });
 });
}
if(import.meta.main)console.log(JSON.stringify(listing(),null,2));
