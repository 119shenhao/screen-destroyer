import type {HapticEngine,Pattern} from './engine.ts';
type Beat=[offset:number,length:number,level:number];
type Profile={priority:number,sharp:number,beats:Beat[],motor?:boolean};
function profile(priority:number,sharp:number,beats:Beat[],motor=false):Profile{
 return {priority,sharp,beats,motor};
}
// Initial tuning only. No random draws from the gameplay RNG.
export const profiles={
 hammer:profile(4,.73,[[0,29,1],[35,13,.38],[56,8,.16]]),
 smg:profile(2,.91,[[0,10,.48]]),
 shotgun:profile(4,.55,[[0,38,1],[51,24,.32]]),
 bomb:profile(5,.42,[[0,53,1],[65,42,.64],[123,32,.4],[184,24,.19]]),
 tesla:profile(2,1,[[0,8,.68],[19,5,.32],[47,10,.51]]),
 drill:profile(1,.76,Array.from({length:12},(_,i)=>[i*24,17,i%3?.38:.5]),true),
 saw:profile(1,.39,Array.from({length:5},(_,i)=>[i*61,43,i%2?.43:.68]),true),
 flamethrower:profile(1,.12,[[0,90,.19],[90,110,.24],[200,90,.21]],true),
 laser:profile(1,.64,[[0,300,.12]],true),
 freeze:profile(1,.86,[[0,15,.23],[126,14,.19],[248,16,.24]],true),
 acid:profile(1,.32,[[0,9,.18],[41,14,.24],[173,8,.14],[275,12,.23]],true)
};
export type Tool=keyof typeof profiles;
export type Contact={before:number,after?:number,bug?:number,spin?:number,ice?:boolean};
// Intact, cracked glass, LCD, backlight, PCB, void.
const resistance=[1,.94,.75,.55,.91,.23],edge=[1,1,.72,.38,.58,.22];
export function resolve(tool:Tool,c:Contact):Pattern{
 const p=profiles[tool],bug=Math.min(1,c.bug??0);
 const through=c.before<5&&c.after===5;
 const gain=bug?.46+.24*bug:resistance[c.before];
 const sharp=bug?.19:p.sharp*edge[c.before];
 const speed=c.spin===undefined?1:.4+.6*Math.round(c.spin*8)/8;
 const base=tool==='hammer'?0:tool==='bomb'?.84:.46;
 const beats=p.beats.map(([at,ms,power])=>({at,ms,power:power*(base+(1-base)*gain)*speed,sharp}));
 if(through||c.ice){
  const end=beats[beats.length-1]!;
  // Put the contact accent first, within the same actuator envelope.
  if(p.motor||tool==='smg'||tool==='tesla'){
   beats[0]={at:0,ms:Math.min(beats[0].ms,17),power:.72,sharp:1};
  }else beats.push({at:end.at+end.ms+8,ms:11,power:c.ice?.54:.37,sharp:1});
 }
 return beats;
}
export function feedback(engine:HapticEngine,tool:Tool,c:Contact,generation=engine.generation){
 const p=profiles[tool];
 return engine.play(resolve(tool,c),p.priority,generation,p.motor?'motor':'impact');
}
