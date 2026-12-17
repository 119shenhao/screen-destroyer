// Generate the exact, locked, browser-compatible kernel for Node and Vite.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {prepareBoundedFloat} from './prepare-bounded-clip.mjs';
const entry=fileURLToPath(prepareBoundedFloat(true));
const declaration=entry.replace(/\.mjs$/,'.d.mts');
const code="import type {MultiPolygon,Polygon} from 'polygon-clipping';\ntype Operation=(first:Polygon|MultiPolygon,...rest:(Polygon|MultiPolygon)[])=>MultiPolygon;\ndeclare const kernel:{union:Operation;difference:Operation;intersection:Operation;xor:Operation};\nexport default kernel;\n";
const tmp=declaration+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,code);fs.renameSync(tmp,declaration);
