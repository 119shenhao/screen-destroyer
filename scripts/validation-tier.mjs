import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const full='full', normal='normal', light='light';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:16*1024*1024});
const sha=/^[0-9a-f]{40}$/;
// Only pure permutations of complete, unchanged weapon buttons are light.
export function menuPermutation(before,after){
 const split=s=>{
  const match=s.match(/(<div class="weapon-row">)([\s\S]*?)(<\/div>)/);
  if(!match)return null;
  const buttons=match[2].match(/<button\b[\s\S]*?<\/button>/g);
  if(!buttons||buttons.join('')!==match[2])return null;
  return {rest:s.replace(match[0],match[1]+match[3]),buttons:buttons.sort()};
 };
 const a=split(before),b=split(after);
 return !!a&&!!b&&a.rest===b.rest&&JSON.stringify(a.buttons)===JSON.stringify(b.buttons);
}
export function classify(paths,readHtml=()=>false){
 let tier=light;
 for(const p of paths){
  if(p==='AGENTS.md'||p==='docs/DEVELOPMENT_VALIDATION.md'||p==='docs/ARCHITECTURE_V2.md')return full;
  if(/^docs\/[^/]+\.md$/.test(p)||p==='README.md')continue;
  if(/^src\/assets\/icons\/[a-z0-9-]+\.webp$/.test(p)||/^src\/locales\/(?:home|infestation|messages|monetization|ui)\.ts$/.test(p))continue;
  if(p==='src/default-weapon.json')continue;
  if(p==='index.html'&&readHtml())continue;
  // Explicit allowlist: no shared material, damage, population or render-engine code.
  if(p==='index.html'||p==='src/style.css'||p==='src/weapon-scroll.ts'||p==='src/dock-neon.ts'||p==='src/i18n.ts'||p==='src/engine-native/tool-art.ts'||p==='src/engine-native/weapon-art.ts'||p==='src/haptics/profiles.ts'||/^src\/(?:drill|saw|shotgun|laser|menu|squash)-audio\.ts$/.test(p)){tier=normal;continue;}
  return full;
 }
 return tier;
}
export async function resolveTier({event,head,fetchLive=fetch}){
 if(event!=='push'||!sha.test(head??''))return {tier:full,reason:'manual/full or missing head'};
 try{
  // Compare against the last actually served candidate, not merely the last
  // push: canceled or failed intermediate commits must not be overlooked.
  const response=await fetchLive('https://119shenhao.github.io/screen-destroyer/?validation='+head,{cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('live unavailable');
  const base=(await response.text()).match(/<meta name="build-commit" content="([0-9a-f]{40})">/)?.[1];
  if(!base||base===head)throw Error('no distinct verified live baseline');
  git('merge-base','--is-ancestor',base,head);
  const paths=git('diff','--name-only','--no-renames','-z',base,head).split('\0').filter(Boolean);
  const tier=classify(paths,()=>menuPermutation(git('show',base+':index.html'),git('show',head+':index.html')));
  return {tier,base,paths,reason:'cumulative diff from live candidate'};
 }catch(e){return {tier:full,reason:'uncertain baseline/diff: '+String(e.message)};}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=await resolveTier({event:process.env.GITHUB_EVENT_NAME,head:process.env.GITHUB_SHA});
 console.log('VALIDATION_TIER',JSON.stringify(result));
 appendFileSync(process.env.GITHUB_OUTPUT,'tier='+result.tier+'\n');
 appendFileSync(process.env.GITHUB_STEP_SUMMARY,'## Recommended validation level (not authorization): '+({light:'L1',normal:'L2',full:'L3'}[result.tier])+'\n\nReason: '+result.reason.replace(/[\r\n]/g,' ')+'\n\nBaseline: '+(result.base??'none')+'\n\nAll routine builds execute L1 only. L2/L3 require explicit owner approval; full release acceptance requires authorized L3 success for this exact SHA.\n');
}
