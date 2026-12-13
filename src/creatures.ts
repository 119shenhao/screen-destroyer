import type {Instinct} from './ecology.ts';
// Body coordinates use the original 36-unit local rig. First three zones
// are sensory, motor and abdominal tissue. Appendages can be absent.
export type Zone=readonly [number,number,number,number];
export type Species={
 role?:'worker'|'soldier'; soldier?:Species;
 wings?:number; sting?:boolean; ceiling?:number;
 spiral?:boolean; jump?:boolean; segmented?:boolean; curlShell?:number;
 grip?:'arms'|'forceps'; organs?:readonly Zone[];
 instinct:Instinct; id:string; zones:readonly Zone[]; left:number[]; right:number[]; limbs:number[];
 motion:'crawl'|'fly'|'wriggle'; antenna:boolean; brood:boolean;
 width:number;flex:number;passage:number;escape:number;weight:number;early:number;
 speed:number; length:number; shell:number; heat:number; acid:number; shock:number;
};
export function defineSpecies(id:string,body:readonly Zone[],legs:readonly Zone[],
  options:Partial<Omit<Species,'id'|'zones'|'left'|'right'|'limbs'>>={}):Species {
 if(!id||body.length!==3||[...body,...legs].some(z=>!z.every(Number.isFinite)||z[2]<=0||z[3]<=0))throw Error('invalid anatomy');
 const left=legs.map((_,i)=>3+i),right=left.map(i=>i+legs.length);
 const result:Species={id,instinct:{tactic:'prey',prey:[],power:0,venom:0,interval:1,sense:90},zones:[...body,...legs,...legs.map(([x,y,a,b]):Zone=>[x,-y,a,b]),...options.organs??[]],
   left,right,limbs:[...left,...right],motion:'crawl',antenna:true,brood:false,
   width:1,flex:1,passage:1,escape:1,weight:1,early:1,speed:1,length:1,shell:1,heat:1,acid:1,shock:1,...options};
 for(const n of [result.width,result.flex,result.escape,result.weight,result.early,result.passage,result.speed,result.length,result.shell,result.heat,result.acid,result.shock])
   if(!Number.isFinite(n)||n<=0)throw Error('invalid trait');
 return result;
}
export const roach=defineSpecies('roach',[[14,0,4.4,3.8],[7,0,7,6.5],[-6,0,12,7]],
 [[11,-9,6,5],[0,-10,6,5],[-11,-10,7,5]],{brood:true});
export const species=new Map([[roach.id,roach]]);
export function registerSpecies(def:Species){
 if(species.has(def.id))throw Error('duplicate species '+def.id);
 species.set(def.id,def);
 return def;
}
export function traits(b:{species?:Species}){return b.species??roach;}

export type BirthSource='expansion'|'initial'|'manual'|'zone'|'scene'|'first'|'ordinary'|'rescue'|'wave'|'brood';
export function selectSpecies(source:BirthSource,progress:number,random:()=>number){
 if(source==='initial'||source==='brood'||species.size===1)return roach;
 let total=0;
 const weights=(s:Species)=>s.weight*(progress<.1?s.early:1);
 for(const s of species.values())total+=weights(s);
 let pick=random()*total;
 for(const s of species.values())if((pick-=weights(s))<0)return s;
 return roach;
}

export function passageWidth(b:{species?:Species;size:number;shape:number;curl?:number}){
 const d=traits(b);
 return b.size*b.shape*d.width*d.flex/d.length*(1+(b.curl??0)*(d.spiral ? 2.8 : d.curlShell ? .6 : -.15));
}
