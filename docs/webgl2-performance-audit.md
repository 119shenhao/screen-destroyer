# WebGL2 performance regression audit

Baseline: main (Canvas2D weapon overlays) versus d61d1e5 (WebGL2 experiment). User's iPhone 12 Pro Max reports acid, freeze and flame substantially slower than production, especially after hammer damage. The previous queueing fix removed the hard freeze, but is not a throughput fix.

## Confirmed source-level differences
- Production acid scars are cached 96px canvas sprites and frost haze/crystals are cached 80px sprites; production draws them using drawImage. The migration reconstructs procedural shader calls and many thousands of triangles for every dirty cell and neighboring tile. CPU geometry caching still copies all vertex data into a GPU streaming buffer. This is a regression in algorithmic workload, not a GPU API limitation.
- Single WebGL context does not mean single render pass. Group keeps a full-screen texture/FBO per logical layer, a full-screen static composite, and a final high-DPR composite. A 1284x2778 RGBA8 surface is approximately 13.6 MiB before other targets. Tile scissor reduces fragment coverage but does not automatically remove framebuffer transitions or CPU submission cost.
- Flame uses density accumulation, a shading pass, ember pass and a separate full-screen output; weapon model/smoke can force this path to update at animation cadence. Overlapping procedural smoke/jet pixels and old damage must be measured separately.
- The previous damage queue bounded synchronous work, but did not lower cost per cell, and cannot guarantee a GPU frame budget.
- Production's acid scar update was capped at 20 Hz; the emergency patch removed this throttle. Restore it while held, preserving pending work.

## First corrective implementation
GPU-native immutable atlas: 64 slots, 128x128 each, 4 MiB total, one-time rasterization into a GPU texture. Per dirty region, acid art is one instanced stamp batch and frost is two (haze, crystals), preserving the paint order. Fallback to the old vector path if the atlas cannot initialize. No per-frame Canvas2D rasterization. Sampling and the procedural art remain; pixel-identical rendering is not yet verified.

## Measurement
Open /webgl2/?perf=1 to expose the debug-only HUD. It reports rAF frame P95, synchronous CPU submission P95 (not GPU elapsed time), average draw calls, FBO binds, streamed bytes and pending damage tiles. This is not a real-device GPU profile. Compare fresh/reset scenarios: 5 hammer strikes; acid held 5s + runoff 4s; flame and freeze 5s each; repeat over existing hammer damage. Test the same scene on main and the candidate on actual iOS/Android devices. Target frame budget 16.7ms at 60 Hz. Do not call the migration successful until measured faster and visually acceptable.

## Next architecture work
Separate static damage art from moving jets and use GPU instancing for repeated immutable assets. Replace the full-screen-per-weapon compositor with bounded local targets or direct ordered draws; measure fill bandwidth before changing output resolution. Separate model and fire updates and cache stable thermal geometry; investigate actual GPU timings on device. Keep production unchanged. No guaranteed mobile FPS or exact visual equivalence has been established.
