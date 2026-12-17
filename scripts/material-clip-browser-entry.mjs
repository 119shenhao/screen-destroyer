import bounded from '../node_modules/polygon-clipping/dist/sd-bounded.mjs';
import {experimentalClipper} from '../src/material-clip-kernel.ts';
export const raw=bounded;
export const hybrid=experimentalClipper('hybrid',bounded);
