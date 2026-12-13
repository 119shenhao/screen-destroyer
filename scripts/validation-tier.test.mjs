import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classify,menuPermutation,resolveTier} from './validation-tier.mjs';
test('only explicit cosmetic paths are light',()=>{
 assert.equal(classify(['docs/TASKS.md','src/assets/icons/smg.webp','src/locales/ui.ts']),'light');
 assert.equal(classify(['index.html'],()=>true),'light');
 assert.equal(classify(['src/default-weapon.json']),'light');
 assert.equal(classify(['src/default-weapon.json','index.html'],()=>true),'light');
 assert.equal(classify(['src/default-weapon.json','src/main.ts']),'full');
 assert.equal(classify(['index.html'],()=>false),'normal');
 assert.equal(classify(['src/style.css','src/engine-native/weapon-art.ts']),'normal');
 assert.equal(classify(['src/haptics/profiles.ts']),'normal');
});
test('unknown, core, workflow and test changes always escalate',()=>{
 for(const path of ['src/main.ts','src/bugs.ts','src/infestation.ts','src/material-dose.ts','src/engine-native/scene.ts','src/smg.ts','scripts/native-game-regression.mjs','.github/workflows/pages.yml','package-lock.json','AGENTS.md','docs/DEVELOPMENT_VALIDATION.md','docs/ARCHITECTURE_V2.md','new-file.ts']){
  assert.equal(classify(['src/locales/ui.ts',path]),'full',path);
 }
});
test('pure permutation must preserve every button and everything outside the row',()=>{
 const a='<button id="a" aria-pressed="true">A</button>',b='<button id="b">B</button>';
 const html=x=>'<main></main><div class="weapon-row">'+x+'</div>';
 assert(menuPermutation(html(a+b),html(b+a)));
 assert(!menuPermutation(html(a+b),html(b+a.replace('true','false'))));
 assert(!menuPermutation(html(a+b),html(b+a)+'<p>new</p>'));
 assert(!menuPermutation(html(a+b),html(a)));
});
test('manual and missing or unavailable baseline fail closed',async()=>{
 assert.equal((await resolveTier({event:'workflow_dispatch',head:'a'.repeat(40)})).tier,'full');
 assert.equal((await resolveTier({event:'push',head:'invalid'})).tier,'full');
 assert.equal((await resolveTier({event:'push',head:'a'.repeat(40),fetchLive:async()=>({ok:false})})).tier,'full');
 assert.equal((await resolveTier({event:'push',head:'a'.repeat(40),fetchLive:async()=>({ok:true,text:async()=>'<html></html>'})})).tier,'full');
});

// The risk classifier is advisory; no push, default dispatch or rerun may authorize heavy work.
test('heavy browser checks and optional benchmark require explicit fresh manual approval',()=>{
 const pages=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 const lab=readFileSync(new URL('../.github/workflows/native-engine-ci.yml',import.meta.url),'utf8');
 const guard="github.event_name == 'workflow_dispatch' && inputs.approve_heavy_validation == true && github.run_attempt == '1'";
 for(const workflow of [pages,lab]){
  assert.match(workflow,/workflow_dispatch:\s+inputs:\s+approve_heavy_validation:[\s\S]*?type: boolean\s+required: false\s+default: false/);
 }
 assert(pages.includes("name: Verify infestation, escape and 100/150/200 living insects\n        if: "+guard+"\n"));
 assert.equal((pages.match(/node scripts\/infestation-browser\.mjs/g)??[]).length,1);
 assert(lab.includes("foundation:\n    if: "+guard+"\n"));
});
