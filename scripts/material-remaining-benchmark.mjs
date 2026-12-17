import ops from 'polygon-clipping';
import {selfTest,benchmark} from './material-remaining-prototype.mjs';
console.log(JSON.stringify({selfTest:selfTest(ops)}));
for(const [n,s] of [[20,false],[100,false],[300,false],[300,true]])console.log(JSON.stringify(benchmark(ops,n,s)));
