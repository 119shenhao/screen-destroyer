import {record,storage} from './save.ts';
type Settings={revision:number,hint:boolean,language:string,icons:boolean,sound:boolean,vibration:boolean};
const settings=record(storage,'settings',async()=>JSON.stringify({
 revision:1,hint:localStorage.getItem('screen-destroyer.weapon-scroll-hint.v1')==='1',language:localStorage.getItem('screen-destroyer.language')??'system',
 icons:localStorage.getItem('screen-destroyer.wallpaper-icons')!=='false',sound:true,vibration:true
}),s=>{
 if(!Number.isSafeInteger(s.revision)||Number(s.revision)<1||typeof s.language!=='string')throw Error('Invalid settings');
 if(!Object.hasOwn(s,'hint'))s.hint=false;
 if(typeof s.hint!=='boolean')throw Error('Invalid hint');
 for(const key of ['sound','vibration','icons']){
  if(!Object.hasOwn(s,key))s[key]=true;
  if(typeof s[key]!=='boolean')throw Error('Invalid setting');
 }
});
let state:Settings|undefined;
let ready:Promise<Settings|undefined>|undefined;
export function loadSettings(){
 return ready??=settings.read().then(raw=>state=JSON.parse(raw!) as Settings).catch(()=>{
  console.warn('Settings protected');return undefined;
 });
}
let pending:Partial<Settings>={},writing=false;
export function updateSettings(change:Partial<Omit<Settings,'revision'>>){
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
