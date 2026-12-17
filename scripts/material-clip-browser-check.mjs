import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {build} from 'vite';
import {prepareBoundedFloat} from './prepare-bounded-clip.mjs';
prepareBoundedFloat();
const out=path.resolve('native-game-results/material-next/browser');
await build({configFile:false,build:{target:['es2020','safari15','ios15'],outDir:out,emptyOutDir:true,minify:false,lib:{entry:path.resolve('scripts/material-clip-browser-entry.mjs'),name:'SDClipBudget',formats:['iife'],fileName:()=> 'bounded.js'}}});
const ctx=vm.createContext({console,performance,fixtureJSON:fs.readFileSync('scripts/fixtures/material-clip-pathology.json','utf8')});
vm.runInContext(fs.readFileSync(path.join(out,'bounded.js'),'utf8'),ctx,{timeout:3000});
assert.equal(vm.runInContext('typeof process',ctx),'undefined');
const result=JSON.parse(vm.runInContext(`JSON.stringify(JSON.parse(fixtureJSON).map(f=>{
 const start=performance.now();let rawError=null;
 try{SDClipBudget.raw[f.kind](f.first,...f.rest)}catch(e){rawError=String(e)}
 const rawMs=performance.now()-start,t=performance.now(),actual=SDClipBudget.hybrid[f.kind](f.first,...f.rest);
 return {id:f.id,rawError,rawMs,hybridMs:performance.now()-t,match:JSON.stringify(actual)===JSON.stringify(f.expected)}
}))`,ctx,{timeout:5000}));
const oversized=vm.runInContext(`(()=>{try{SDClipBudget.raw.union(Array.from({length:4100},(_,i)=>[[[i*3,0],[i*3+1,0],[i*3+1,1],[i*3,1],[i*3,0]]]));return false}catch(e){return /input vertex budget/.test(String(e))}})()`,ctx,{timeout:2000});
const report={target:'safari15/ios15',environment:'VM with no process (not actual browser)',oversized,result,passed:oversized&&result.every(r=>r.match&&r.hybridMs<100&&r.rawMs<100)};
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report));console.log('BROWSER_BUDGET_RESULT '+JSON.stringify(report));assert.ok(report.passed,'browser bundle budget regression failed');
