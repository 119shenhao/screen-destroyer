// CPU-only test injection of the same backend used by the preview switch.
// The generator is run once by the workflow before starting worker processes.
import {setGeometryExperiment} from '../src/clip.ts';
import {integerClip} from '../src/material-clip-kernel.ts';
import bounded from '../node_modules/polygon-clipping/dist/sd-bounded-compact.mjs';
setGeometryExperiment({backend:bounded,recover:(kind,first,rest)=>integerClip(kind,first,rest,1e8,false)});
