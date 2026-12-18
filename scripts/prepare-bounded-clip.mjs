// Experimental-only deterministic patch of locked polygon-clipping 0.15.7.
// Upstream MIT: https://github.com/mfogel/polygon-clipping/tree/v0.15.7
// Original dependency remains untouched; generated ESM is not a game entry.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url)),dir=path.join(root,'node_modules/polygon-clipping');
export const generated=path.join(dir,'dist/sd-bounded.mjs');
function one(s,re,replacement){
 assert.equal([...s.matchAll(new RegExp(re.source,re.flags.replace('g','')+'g'))].length,1,'upstream patch anchor changed: '+re);
 return s.replace(re,replacement);
}
export function prepareBoundedFloat(compact=false){
 const pkg=JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'));assert.equal(pkg.version,'0.15.7');
 let s=fs.readFileSync(path.join(dir,pkg.module),'utf8');
 for(const n of ['POLYGON_CLIPPING_MAX_QUEUE_SIZE','POLYGON_CLIPPING_MAX_SWEEPLINE_SEGMENTS'])
  s=one(s,new RegExp('(?:const|let|var)\\s+'+n+'\\s*=\\s*[^;]+;'),'var '+n+' = 512;');
 s=one(s,/operation\.type\s*=\s*type\s*;/,m=>m+
  '\n    var sdVertexCount = 0;\n'+
  '    function sdCount(g) { if (Array.isArray(g)) { if (typeof g[0] === "number") { if (!Number.isFinite(g[0]) || !Number.isFinite(g[1])) throw new Error("Invalid geometry coordinate"); if (++sdVertexCount > 20000) throw new Error("Infinite loop protection: input vertex budget"); } else { for (var q of g) sdCount(q); } } }\n'+
  '    sdCount(geom); for (var g of moreGeoms) sdCount(g);\n'+
  '    POLYGON_CLIPPING_MAX_QUEUE_SIZE = Math.min(32768, Math.max(512, 2 * sdVertexCount + 64));\n'+
  '    POLYGON_CLIPPING_MAX_SWEEPLINE_SEGMENTS = POLYGON_CLIPPING_MAX_QUEUE_SIZE;\n'+
  '    var sdEventLimit = Math.min(200000, Math.max(2048, 16 * sdVertexCount));\n');
 s=one(s,/while\s*\(node\)\s*\{\s*(?:const|let|var)\s+evt\s*=\s*node\.key\s*;/,m=>
  'var sdEvents = 0;\n    '+m.replace(/\{\s*/,'{\n      if (++sdEvents > sdEventLimit) throw new Error("Infinite loop protection: sweep event budget");\n      '));
 // A queue bound alone cannot interrupt a cycle inside a single event.
 // Each tree walk may visit at most the currently occupied nodes. Keep
 // a separate budget for consumed chains, ring assembly and nesting.
 if(compact){
  s=one(s,/var sdEventLimit = [^;]+;/,m=>m+'\n    operation.sdWalkLeft = 8 * sdEventLimit;');
  const guard='if (--operation.sdWalkLeft < 0) throw new Error("Infinite loop protection: inner traversal budget");';
  for(const name of ['consumer','consumee']){
   const loop='while ('+name+'.consumedBy) '+name+' = '+name+'.consumedBy;';
   s=one(s,new RegExp(loop.replace(/[().]/g,'\\$&')),()=> 'while ('+name+'.consumedBy) { '+guard+' '+name+' = '+name+'.consumedBy; }');
  }
  for(const direction of ['prev','next']){
   const re=new RegExp('while \\('+direction+'Seg === undefined\\) \\{');
   const limit='sd'+direction+'Left';
   s=one(s,re,m=>'let '+limit+' = this.tree.size;\n    '+m+
    '\n      if (--'+limit+' < 0) throw new Error("Infinite loop protection: '+direction+' neighbor cycle");');
  }
  const rings=/while \(true\) \{/g;
  assert.equal([...s.matchAll(rings)].length,3,'unexpected polygon ring walks');
  s=s.replace(rings,m=>m+' '+guard);
 }
 assert(!/process\.env\.POLYGON_CLIPPING_MAX_/.test(s));
 if(compact){
  // The singleton is initialized by its constructor. Every completed call
  // now resets on the normal path OR in finally (including early return).
  // Avoid rebuilding two empty coordinate indexes at the next call.
  const reset=/rounder\.reset\(\);/g;
  assert.equal([...s.matchAll(reset)].length,2,'unexpected upstream reset count');
  s=s.replace(/rounder\.reset\(\);/,'var sdReset = false; try {');
  s=one(s,/rounder\.reset\(\);/,'rounder.reset(); sdReset = true;');
  s=one(s,/return result\.getGeom\(\);/,'return result.getGeom(); } finally { if (!sdReset) rounder.reset(); }');
  // Do not send an arbitrarily huge admitted-input failure to an unbounded
  // synchronous fallback. Explicit failure; caller must partition/defer.
  s=one(s,/Infinite loop protection: input vertex budget/,'Geometry input vertex budget exceeded');
 }
 const destination=compact?path.join(dir,'dist/sd-bounded-compact.mjs'):generated;
 const temporary=destination+'.'+process.pid+'.tmp';
 fs.writeFileSync(temporary,s);fs.renameSync(temporary,destination);
 return pathToFileURL(destination).href;
}
