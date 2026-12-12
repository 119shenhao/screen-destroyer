import {defineSpecies,registerSpecies} from './creatures.ts';
import type {Instinct} from './ecology.ts';

const legs=(pairs:number,length:number,spread:number)=>Array.from({length:pairs},(_,i)=>
 [length*(1-2*i/(pairs-1)),-spread,Math.min(5,18/pairs),spread*.52] as const);
const behaviour=(tactic:Instinct['tactic'],prey:string[],power:number,interval:number,venom=0,sense=104)=>
 ({tactic,prey,power,interval,venom,sense});
registerSpecies(defineSpecies('spider',[[12,0,5,5],[5,0,7,7],[-8,0,10,9]],legs(4,12,13),{
 antenna:false,width:1.25,flex:.85,speed:1.24,length:.94,weight:.37,early:.32,escape:.7,
 instinct:behaviour('ambush',['roach','fly','ant','silverfish'],.43,.82,.18)}));
registerSpecies(defineSpecies('centipede',[[16,0,3,3],[7,0,7,3],[-7,0,11,3]],legs(11,15,5),{
 width:.73,flex:.67,speed:1.22,length:1.42,weight:.28,early:.26,passage:1.14,shell:.93,
 instinct:behaviour('pursue',['roach','ant','maggot','silverfish','spider'],.32,.65,.1)}));
registerSpecies(defineSpecies('ant',[[13,0,5,5],[3,0,6,3],[-10,0,8,5]],legs(3,8,9),{
 width:.63,flex:.8,length:.56,speed:1.13,shell:.78,weight:.87,early:1.15,passage:.82,
 instinct:behaviour('pack',['maggot','roach','beetle','centipede'],.21,.52)}));
registerSpecies(defineSpecies('fly',[[13,0,5,6],[5,0,6,6],[-7,0,10,5]],legs(3,7,8),{
 antenna:false,width:.7,flex:.78,length:.64,weight:.55,speed:1.95,motion:'fly',escape:1.45,
 passage:.78,shock:.75,shell:.7,instinct:behaviour('prey',[],0,1)}));
