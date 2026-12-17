import { defineConfig } from 'vite';
import {fileURLToPath} from 'node:url';
import {prepareBoundedFloat} from './scripts/prepare-bounded-clip.mjs';
export default defineConfig(({mode,command})=>{
 const preview=command==='serve'||mode==='developer-preview';
 const generated=preview?fileURLToPath(prepareBoundedFloat(true)):undefined;
 return {
  base:'./',
  plugins:[{
   name:'screen-destroyer-preview-geometry',
   resolveId(id){if(id==='virtual:sd-bounded-geometry')return generated??'\0sd-disabled-geometry';},
   load(id){if(id==='\0sd-disabled-geometry')return 'export default null;';}
  }],
  build:{
   target:['es2020','safari15','ios15'],
   cssTarget:['safari15','ios15'],
   outDir:'dist',
   emptyOutDir:true,
   sourcemap:false,
   rollupOptions:{input:mode==='engine-lab'?{game:'index.html',engine:'engine-lab.html'}:{game:'index.html'}}
  }
 };
});
