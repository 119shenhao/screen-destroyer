import test from 'node:test';import assert from 'node:assert/strict';
import {WeaponAccess,PAID_TOOLS,PRODUCT_ID,readPrice} from '../src/weapon-access.ts';
import {monetizationText} from '../src/locales/monetization.ts';
import {ui} from '../src/locales/ui.ts';
test('native sessions lock nine weapons independently; preview and permanent ownership allow all',()=>{const a=new WeaponAccess(true);assert.equal(PAID_TOOLS.size,9);for(const id of ['hammer','smg','bugs'])assert.ok(a.canUse(id));for(const id of PAID_TOOLS)assert.equal(a.canUse(id),false);a.reward('bomb');assert.ok(a.canUse('bomb'));assert.equal(a.canUse('laser'),false);assert.equal(new WeaponAccess(true).canUse('bomb'),false);a.owned=true;for(const id of PAID_TOOLS)assert.ok(a.canUse(id));a.owned=false;assert.ok(a.canUse('bomb'));assert.ok(new WeaponAccess(false).canUse('laser'));});
test('only exact store-localized price is accepted; never hardcode a fallback',()=>{assert.equal(readPrice({products:[{productId:PRODUCT_ID,localizedPrice:'￥150'}]}),'￥150');assert.equal(readPrice({products:[{productId:'wrong',localizedPrice:'$0.99'}]}),'');assert.equal(readPrice(null),'');assert.equal(readPrice({products:[{productId:PRODUCT_ID,price:0.99}]}),'');});
test('all existing locales include monetization labels',()=>{assert.deepEqual(Object.keys(monetizationText).sort(),Object.keys(ui).sort());for(const row of Object.values(monetizationText)){assert.equal(row.length,11);assert.ok(row.every(s=>s.trim()));}});

import {readFileSync} from 'node:fs';
test('live UI cannot manufacture payment quotes, purchase grants or earned ad callbacks',()=>{
 const source=readFileSync(new URL('../src/monetization.ts',import.meta.url),'utf8');
 assert.doesNotMatch(source,/\.previewPack\s*\(/);
 assert.doesNotMatch(source,/localizedPrice:\s*['"]TEST['"]/);
 assert.doesNotMatch(source,/earned:\s*true/);
 assert.match(source,/if\(!native\)\{refresh\(\);return;\}/);
 assert.match(source,/if\(native\)ads=adSession/);
 assert.match(source,/native\.showRewardedAd\(weapon,requestId\)/);
});
