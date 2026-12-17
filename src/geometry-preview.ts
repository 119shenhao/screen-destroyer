// Loaded only by explicit session-local developer switch.
import bounded from 'virtual:sd-bounded-geometry';
import {integerClip} from './material-clip-kernel.ts';
import type {GeometryExperiment} from './clip.ts';
export const geometryPreview:GeometryExperiment={
 backend:bounded,
 recover:(kind,first,rest)=>integerClip(kind,first,rest,1e8,false)
};
