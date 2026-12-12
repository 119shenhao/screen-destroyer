import {defineSpecies,registerSpecies,species} from './creatures.ts';
import type {Instinct} from './ecology.ts';

const legs=(pairs:number,length:number,spread:number)=>Array.from({length:pairs},(_,i)=>
 [length*(1-2*i/(pairs-1)),-spread,Math.min(5,18/pairs),spread*.52] as const);
const behaviour=(tactic:Instinct['tactic'],prey:string[],power:number,interval:number,venom=0,sense=104)=>
 ({tactic,prey,power,interval,venom,sense});
registerSpecies(defineSpecies('spider',[[12,0,5,5],[5,0,7,7],[-8,0,10,9]],legs(4,12,13),{
 antenna:false,width:1.25,flex:.85,speed:1.24,length:.94,weight:.37,early:.32,escape:.7,
 instinct:behaviour('ambush',['roach','fly','ant','silverfish','cricket','earwig','house_centipede','mantis','wasp','mosquito','dragonfly','termite','fire_ant','bed_bug'],.43,.82,.18)}));
registerSpecies(defineSpecies('centipede',[[16,0,3,3],[7,0,7,3],[-7,0,11,3]],legs(11,15,5),{
 width:.73,flex:.67,speed:1.22,length:1.42,weight:.28,early:.26,passage:1.14,shell:.93,
 instinct:behaviour('pursue',['roach','ant','maggot','silverfish','spider','cricket','pillbug','caterpillar','slug','earwig','house_centipede','mantis','termite','fire_ant','bed_bug','millipede'],.32,.65,.1)}));
registerSpecies(defineSpecies('ant',[[13,0,5,5],[3,0,6,3],[-10,0,8,5]],legs(3,8,9),{
 width:.63,flex:.8,length:.56,speed:1.13,shell:.78,weight:.87,early:1.15,passage:.82,
 instinct:behaviour('pack',['maggot','roach','beetle','centipede','caterpillar','pillbug','slug','bed_bug'],.21,.52)}));
registerSpecies(defineSpecies('fly',[[13,0,5,6],[5,0,6,6],[-7,0,10,5]],legs(3,7,8),{
 antenna:false,width:.7,flex:.78,length:.64,weight:.55,speed:1.95,motion:'fly',escape:1.45,
 passage:.78,shock:.75,shell:.7,instinct:behaviour('prey',[],0,1)}));
registerSpecies(defineSpecies('beetle',[[14,0,4,5],[7,0,7,8],[-6,0,12,9]],legs(3,9,11),{
 width:1.36,flex:1,length:1.05,weight:.37,early:.48,speed:.68,passage:1.22,escape:.6,shell:1.6,heat:1.18,acid:.84,
 instinct:behaviour('guard',['slug'],.55,.92)}));
registerSpecies(defineSpecies('silverfish',[[14,0,4,4],[6,0,7,5],[-7,0,11,3]],legs(3,6,6),{
 width:.65,flex:.68,length:.88,weight:.56,early:1.3,speed:1.55,passage:.73,escape:1.56,shell:.76,
 instinct:behaviour('prey',[],0,1)}));
registerSpecies(defineSpecies('maggot',[[14,0,4,3],[6,0,7,5],[-7,0,11,5]],[],{
 antenna:false,motion:'wriggle',length:.65,width:.57,flex:.61,weight:.54,speed:.48,escape:1.05,shell:.6,heat:.82,acid:1.2,
 instinct:behaviour('prey',[],0,1)}));
registerSpecies(defineSpecies('scorpion',[[12,0,5,4],[4,0,7,6],[-7,0,10,6]],legs(4,10,10),{
 antenna:false,width:1.14,flex:.94,length:1.14,weight:.19,early:.18,speed:.89,passage:1.1,shell:1.33,escape:.48,shock:.78,
 instinct:behaviour('pursue',['spider','roach','centipede','ant','beetle','cricket','pillbug','mantis','house_centipede','earwig','wasp','termite','fire_ant','millipede'],.36,1.18,.34,88)}));

// Length relative to the 36-unit rig, speed and shell are multipliers, cooldowns in seconds.
registerSpecies(defineSpecies('mantis',[[15,0,4,5],[6,0,7,2.6],[-8,0,10,4]],
 [[16,-9,7,5],[1,-10,5,5],[-11,-12,6,6]],{
 grip:'arms',length:1.24,width:.8,flex:.85,speed:.95,weight:.21,early:.35,
 instinct:behaviour('ambush',['fly','cricket','caterpillar','roach','ant','house_centipede','earwig','mosquito','dragonfly','wasp','termite','fire_ant'],.65,1.1)}));
registerSpecies(defineSpecies('house_centipede',[[16,0,3,3],[7,0,7,2.4],[-7,0,11,2.5]],legs(15,15,14),{
 length:1.23,width:.64,flex:.76,speed:2.2,shell:.65,weight:.19,early:.54,
 instinct:behaviour('pursue',['roach','silverfish','ant','maggot','fly','cricket','earwig','mosquito','termite','fire_ant','bed_bug'],.28,.48,.08)}));
registerSpecies(defineSpecies('earwig',[[15,0,4,3],[7,0,6,4],[-6,0,10,3.6]],legs(3,8,7),{
 grip:'forceps',organs:[[-20,-3,6,3],[-20,3,6,3]],length:.9,width:.75,flex:.78,speed:1.1,weight:.23,
 instinct:behaviour('pursue',['maggot','silverfish','ant','caterpillar','termite','bed_bug'],.30,.70)}));

const rings=(count:number,radius:number)=>Array.from({length:count},(_,i)=>
 [12-27*i/(count-1),0,17/count+1,radius] as const);
registerSpecies(defineSpecies('cricket',[[14,0,5,5],[6,0,7,5],[-7,0,11,5]],
 [[10,-7,5,4],[1,-9,4,5],[-11,-11,8,6]],{
 jump:true,length:.92,width:.93,flex:.81,speed:1.35,shell:.90,weight:.24,
 instinct:behaviour('guard',[],.12,1)}));
registerSpecies(defineSpecies('pillbug',[[14,0,4,5],[6,0,6,6],[-7,0,10,6]],legs(7,12,7),{
 segmented:true,organs:rings(8,6.8),curlShell:2.2,length:.75,width:1.08,speed:.55,shell:1.4,weight:.22}));
registerSpecies(defineSpecies('caterpillar',[[15,0,4,4],[6,0,7,4],[-7,0,10,4]],legs(8,13,5),{
 segmented:true,organs:rings(11,5),motion:'wriggle',width:.9,flex:.74,speed:.42,shell:.55,weight:.25}));
registerSpecies(defineSpecies('slug',[[15,0,4,3],[6,0,6,4],[-7,0,10,4]],[],{
 segmented:true,organs:rings(13,4.7),motion:'wriggle',width:.88,flex:.47,speed:.28,shell:.45,weight:.18}));

const wings=[[-3,-9,9,5],[-3,9,9,5]] as const;
registerSpecies(defineSpecies('wasp',[[14,0,5,5],[5,0,6,4],[-9,0,8,5]],legs(3,7,7),{
 motion:'fly',wings:2,ceiling:27,sting:true,organs:[...wings,[-19,0,4,1.8]],
 length:.86,width:.9,flex:.88,speed:2.1,shell:.85,weight:.19,early:.4,
 instinct:behaviour('pursue',['spider','caterpillar','fly','maggot','mantis','dragonfly','termite'],.34,.85,.3)}));
registerSpecies(defineSpecies('mosquito',[[14,0,3,3],[6,0,5,3],[-7,0,12,1.7]],legs(3,9,13),{
 motion:'fly',wings:2,ceiling:23,organs:wings,antenna:false,
 length:.55,width:.45,flex:.72,speed:2.4,shell:.35,weight:.36,early:1.55,escape:1.65,
 instinct:behaviour('prey',[],0,1,0,111)}));
registerSpecies(defineSpecies('dragonfly',[[15,0,4,6],[8,0,6,3.5],[-7,0,13,1.9]],legs(3,7,6),{
 motion:'fly',wings:4,ceiling:36,organs:[[9,-12,4,11],[9,12,4,11],[1,-12,5,11],[1,12,5,11]],
 antenna:false,length:1.17,width:.7,flex:.87,speed:2.6,shell:.75,weight:.16,early:.28,
 instinct:behaviour('pursue',['mosquito','fly','wasp'],.46,.65)}));

const soldier=defineSpecies('termite',[[13,0,6,6],[4,0,5,4],[-8,0,10,5]],legs(3,9,8),{
 role:'soldier',length:.68,width:.8,flex:.85,speed:.8,shell:.90,
 instinct:behaviour('guard',[],.26,.8)});
registerSpecies(defineSpecies('termite',[[13,0,4,4],[5,0,6,4],[-8,0,10,5]],legs(3,8,7),{
 role:'worker',soldier,length:.54,width:.8,flex:.85,speed:.9,shell:.55,weight:.36,early:1.28,escape:1.45}));
registerSpecies(defineSpecies('fire_ant',[[13,0,5,5],[4,0,5,3],[-10,0,7,5]],legs(3,8,9),{
 length:.59,width:.65,flex:.8,speed:1.3,shell:.8,weight:.34,early:1.2,sting:true,organs:[[-19,0,4,2]],
 instinct:behaviour('pack',['roach','maggot','caterpillar','cricket','silverfish','beetle','centipede','pillbug','slug','bed_bug'],.25,.58,.12)}));

registerSpecies(defineSpecies('bed_bug',[[14,0,3.8,4.6],[8,0,5,7],[-5,0,12,9]],legs(3,9,10),{
 length:.52,width:1.18,flex:.29,escape:1.9,passage:.67,speed:1.05,shell:.65,weight:.32,early:1.3}));
registerSpecies(defineSpecies('millipede',[[16,0,3,3],[7,0,7,3],[-7,0,10,3]],legs(24,15,4.2),{
 segmented:true,organs:rings(18,3.3),curlShell:1.9,spiral:true,length:1.52,width:.73,flex:.83,
 speed:.55,shell:1.2,weight:.22,early:.36,passage:1.27}));

// All active edges must be unique and resolve at the current checkpoint.
export const predators=new Map<string,Set<string>>();
for(const id of species.keys())predators.set(id,new Set());
for(const {id,instinct} of species.values())for(const prey of instinct.prey){
 const reverse=predators.get(prey);
 if(!reverse||id===prey||reverse.has(id))throw Error('invalid prey '+id+' / '+prey);
 reverse.add(id);
}
