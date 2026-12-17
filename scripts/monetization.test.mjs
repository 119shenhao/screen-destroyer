import test from 'node:test';import assert from 'node:assert/strict';
import {WeaponAccess,PAID_TOOLS,PRODUCT_ID,readPrice} from '../src/weapon-access.ts';
import {monetizationText} from '../src/locales/monetization.ts';
import {ui} from '../src/locales/ui.ts';
test('native sessions lock nine weapons independently; preview and permanent ownership allow all',()=>{const a=new WeaponAccess(true);assert.equal(PAID_TOOLS.size,9);for(const id of ['hammer','smg','bugs'])assert.ok(a.canUse(id));for(const id of PAID_TOOLS)assert.equal(a.canUse(id),false);a.reward('bomb');assert.ok(a.canUse('bomb'));assert.equal(a.canUse('laser'),false);assert.equal(new WeaponAccess(true).canUse('bomb'),false);a.owned=true;for(const id of PAID_TOOLS)assert.ok(a.canUse(id));a.owned=false;assert.ok(a.canUse('bomb'));assert.ok(new WeaponAccess(false).canUse('laser'));});
test('only exact store-localized price is accepted; never hardcode a fallback',()=>{assert.equal(readPrice({products:[{productId:PRODUCT_ID,localizedPrice:'￥150'}]}),'￥150');assert.equal(readPrice({products:[{productId:'wrong',localizedPrice:'$0.99'}]}),'');assert.equal(readPrice(null),'');assert.equal(readPrice({products:[{productId:PRODUCT_ID,price:0.99}]}),'');});
test('all existing locales include monetization labels',()=>{assert.deepEqual(Object.keys(monetizationText).sort(),Object.keys(ui).sort());for(const row of Object.values(monetizationText)){assert.equal(row.length,11);assert.ok(row.every(s=>s.trim()));}});

import {purchaseCopy} from '../src/locales/purchase.ts';
import {purchaseBalanceAt,newlyCredited} from '../src/economy/purchase-feedback.ts';
import {orderKey} from '../src/economy/orders.ts';
import {menuCue,menuSamples} from '../src/menu-audio.ts';
test('purchase status localized in all supported locales',()=>{assert.deepEqual(Object.keys(purchaseCopy).sort(),Object.keys(ui).sort());for(const row of Object.values(purchaseCopy)){assert.equal(row.length,5);assert.ok(row.every(s=>s.trim()));assert.ok(row[2].includes('{currency}'));}});
test('purchase count reaches exact credited balance in 500ms',()=>{const a={balance:600,rubies:200},b={balance:800,rubies:200};assert.deepEqual(purchaseBalanceAt(a,b,0),a);assert.deepEqual(purchaseBalanceAt(a,b,250),{balance:700,rubies:200});assert.deepEqual(purchaseBalanceAt(a,b,500),b);assert.deepEqual(purchaseBalanceAt(a,b,900),b);assert.equal(purchaseBalanceAt(a,{balance:600,rubies:400},250).rubies,300);});
test('only pending to credited order triggers purchase arrival',()=>{const o={platform:'ios',env:'test',proof:'123',productId:'sku',state:'credited'};const key=orderKey(o);assert.deepEqual(newlyCredited(new Map([[key,'pending']]),[o]),[o]);for(const state of ['credited','finished','revoked'])assert.deepEqual(newlyCredited(new Map([[key,state]]),[o]),[]);assert.deepEqual(newlyCredited(new Map(),[o]),[]);});
test('distinct half-second purchase cues',()=>{const a=menuSamples(24000,menuCue('purchase-coins'),()=>.6),b=menuSamples(24000,menuCue('purchase-rubies'),()=>.6);assert.equal(a.length,12000);assert.equal(b.length,12000);assert.notDeepEqual(a,b);assert.ok(a.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));assert.ok(b.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));});

test('rewarded ad loading copy covers all shop locales',async()=>{const {shopCopy,adLoadingCopy}=await import('../src/locales/shop.ts');assert.deepEqual(Object.keys(adLoadingCopy).sort(),Object.keys(shopCopy).sort());assert.equal(adLoadingCopy['zh-Hans'],'正在加载广告');});
