import {record,storage} from './save.ts';
type Settings={schemaVersion:1,revision:number,hint:boolean,language:string,icons:boolean,sound:boolean,vibration:boolean};
const settings=record(storage,'settings',s=>{
 if(!Number.isSafeInteger(s.revision)||Number(s.revision)<1||typeof s.language!=='string')throw Error('Invalid settings');
 if(typeof s.hint!=='boolean')throw Error('Invalid hint');
 for(const key of ['sound','vibration','icons']){
  if(typeof s[key]!=='boolean')throw Error('Invalid setting');
 }
});
let state:Settings|undefined;
let ready:Promise<Settings|undefined>|undefined;
export function loadSettings(){
 return ready??=settings.read().then(async raw=>{
  if(raw!==null)return state=JSON.parse(raw) as Settings;
  const initial:Settings={schemaVersion:1,revision:1,language:'system',hint:false,icons:true,sound:true,vibration:true};
  await settings.replace(0,JSON.stringify(initial));
  return state=initial;
 }).catch(()=>{
  console.warn('Settings protected');return undefined;
 });
}
let pending:Partial<Settings>={},writing=false;
export function updateSettings(change:Partial<Omit<Settings,'revision'|'schemaVersion'>>){
 Object.assign(pending,change);
 if(writing)return;
 writing=true;
 void loadSettings().then(async()=>{
  while(state&&Object.keys(pending).length){
   const next:Settings={...state,...pending,revision:state.revision+1};
   pending={};
   await settings.replace(state.revision,JSON.stringify(next));
   state=next;
  }
 }).catch(()=>{state=undefined;console.warn('Settings write failed');}).finally(()=>{writing=false;});
}
