# Native WebGL2 engine rebuild — isolated development branch

Baseline: main at fafb013816a24469c9fd2036294af9ae2ff525fc. Do not modify main or webgl2-experiment, and do not publish this branch over either preview. The old experiment is a regression reference, not a code base.

## Non-negotiable architecture
- Preserve game simulation, controls, audio, localization, monetization, material rules and original art. Use the original Canvas version as the visual/behavior reference.
- One WebGL2 context for the eventual game scene; no Canvas-style path/gradient emulation on the rendering hot path. Atlas immutable art once, batch by compatible state and correct z-order. Offline or one-time Canvas asset baking is allowed, never per-frame Canvas rasterization/uploads.
- One retained damage target in the initial core, one presentation pass, directly ordered dynamic batches. No full-screen-per-weapon FBO scheme. Localize special density buffers only if measured necessary.
- Analytic particle trajectories in the vertex shader where exact physics allows; CPU retains collision, damage, gameplay. Bounded typed arrays and reusable GPU streaming buffers. No per-frame readback. Context loss is handled explicitly.
- Do not claim lower-end device performance or visual parity from software-renderer timings. Keep quality at least equal to production; any intentional adaptive effect quality changes require explicit approval.

## First implementation
The isolated engine-lab.html uses native instanced quads (one texture atlas, one retained damage surface, one final presentation, direct particle batch). Original 48 acid scars, 16 frost assets and one liquid droplet are baked once using the production art functions, then uploaded. Uses the existing ExtraState simulation for acid/frost and real runoff/splash trajectories. The live laboratory deliberately does not yet render all weapon models, frost mist, glass fractures, opaque material cores, insects, thermal fire or full liquid ribbons. Existing game entry stays intact. This is a vertical-slice foundation, not the rewritten game.

CI verifies native pixel output, retained-region correctness, reset, no GL errors, and two draws for a static sprite workload. Same-asset Canvas/GPU benchmark at 100/500/1500 instances; report CPU submit and rAF P95 separately. No mobile performance claim or pass/fail speed gate from SwiftShader alone.

## Milestones and release gates
1. Foundation + identical-input sprite benchmark. Fix all correctness issues.
2. Migrate damage and material geometry with real overlap/depth rules, hammer and acid/frost. Preserve exact static art; benchmark same damage histories.
3. Native fire density/jet, cold mist, liquid ribbons and unified particles. Separate simulation cadence from display refresh; instrument CPU/GPU without blocking.
4. Migrate all remaining weapons, insect skeletons, detached shards and UI layering; retain original game state and sound. Remove legacy scene renderer only after parity.
5. Full regression: every weapon alone and after five hammer strikes; overlapping bombs, sustained flame/acid/freeze, reset, orientation/DPR, photo, pause/resume, all locales and Android bridge. Compare screenshots and sustained frame-time P95, memory, draw calls and upload bytes to main and old WebGL2.
6. Actual iPhone and representative low-end Android verification. Goal 60 FPS iPhone/midrange, 30 FPS minimum target on lower-end devices in heavy workloads; no promise until measured. Deploy separately only after correctness and performance review.

No background agent is assumed; each verified commit is an explicit checkpoint.

## Second checkpoint: real game migration
- The actual game entry now uses the retained native damage surface for acid/frost/laser/thermal/legacy surface marks. Original texture baking is one-time; explicit native shape batches preserve the depth order. Material collision rules and original shared opaque material pass remain intact. Fine line antialiasing and overlap require screenshot comparison.
- Drill, saw and flame weapon retain the production FireSimulation but share one native combustion renderer; density accumulation, turbulence shading, and ember batches replace the three CPU raster paths. The scalar field uses the original logical-resolution sampling; the output is composited at the existing soft-effect resolution. Fire now shares the extra-flames layer below insects; drill/saw fire previously occupied their tool overlay and this ordering needs visual review.
- Transitional game still has the original LCD WebGL context, the native damage context and a lazily created combustion context, plus legacy Canvas overlays. This is not yet the final single-context engine. No full-screen-per-weapon GL FBO system was introduced. Flame jet, cold mist, model art, runoff ribbons and other tools remain production paths until native equivalents pass regression.

## Third checkpoint — six-direction optimization, incremental
- Native crack segment instancing replaces expanded triangle/cap meshes; per-dirty-region updates avoid joining distant marks into a large bounding box. Material geometry sync uses a dedicated depth revision. No reduced particle limits or output resolution.
- Native flame/cold jet shaders use production noise tables, preserve the cold flecks separately. The acid ribbon and runoff retain the original painter pending native visual verification. The shader jet is now below insects in the shared fire layer; verify occlusion and screenshot parity.
- Fixed metal weapon art and healthy insect body art are cached at 3x; articulated legs/antennae, injuries, frost, deaths and other models retain original rendering. These are preparatory caches, not full GPU skeletal instancing.
- Shared combustion buffer streaming and in-place particle compaction reduce allocation. The base LCD shader avoids unused angular math. Full single-context integration and all permanent damage consolidation are not complete; avoid introducing another full-screen-per-tool compositor. Measure against the previous playable revision before release.

Fourth increment: acid jet and its 16 original droplets, extra weapon heat/smoke/steam/glass/ice/spark particles use the shared combustion context and one small sprite batch. Original liquid runoff ribbon, pools and splash painter retained for now; particle physics remain CPU-authoritative. Material dirty rectangles are merged without changing depth order. Native jet and these particles are now composited below insects; verify occlusion. No claim of a finished single-context engine or GPU insect skeleton.

## Single-context and object migration checkpoint
- NativeScene owns the only game WebGL2 context; LCD, retained extra damage, opaque material cores, fire, jets, and native model/particle passes share it. Seven legacy permanent art sources and the shotgun mark source are grouped into cached compositing inputs only on source revisions. No per-frame dynamic Canvas uploads. Static core geometry is GPU-retained. Legacy static glass artwork is not yet fully native.
- Crack instances persist in GPU buffers until the crack set changes. Fire uses bounded logical-density passes and hardware bilinear interpolation of the exact seeded jet noise. Board texture is shared.
- Weapon bodies for all eleven weapons and saw chain links are native atlas instances when native object rendering is selected. Muzzle flash, electric arcs, bomb blast, drill bit stripes and some detailed transient art retain their original painters. Ordinary crawling bugs use explicit native articulated leg and antenna geometry and shell art, on the same animation clock. Complex injured/frozen/airborne/death/overlap cases still use the original layer to protect exact art and z-order; weapon art falls back with them. Do not claim GPU skeletal parity for all states.
- Acid runoff, wet film, splash, bubbles and droplets use explicit GPU shape, line and sprite batches. Extra heat/smoke/glass and SMG analytic particle trajectories use GPU instances; drill and saw use the same sprite engine for dust, glass and smoke when the native object path is active. Physics and particle counts remain unchanged; GPU geometry approximates Canvas antialiasing and must be visually reviewed.

- Static scene compositing uses the same 64-unit dirty tile set as retained damage and material geometry. Ordinary local damage repaints only the affected composite rectangles; LCD and legacy group changes still invalidate the whole static image. Opaque scene targets use RGB8 where framebuffer support permits. Unused legacy group textures and board texture are released; a one-pixel board placeholder serves non-board geometry. Source revisions and exact model group counts are tested.
