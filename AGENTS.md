# Project instructions

- 2026-12-10 owner-approved production cutover: main is the native WebGL2 production and ongoing development branch. Preserve canvas-legacy as the exact old Canvas/hybrid baseline; webgl2-engine-rebuild and webgl2-experiment are historical references, not ongoing deployment inputs. Do not modify or delete these backup branches without explicit approval.
- Main pushes build only the native game and must pass the real-game browser regression before publishing. Preserve one gameplay WebGL2 context, no live Canvas2D gameplay layers, no full-screen per-weapon targets; do not lower quality or particle counts without explicit approval. Offline texture baking and DOM/UI are distinct from the game render path.

- Mobile-first static H5 project; Node.js is a build-time tool only.
- Use TypeScript, Vite, and native WebGL 2. Do not add a third-party rendering engine without approval.
- Read docs/REQUIREMENTS.md, docs/ARCHITECTURE.md and docs/DECISIONS.md before changing the project; track outstanding work in docs/TASKS.md.
- The owner approved public main, GitHub Actions and GitHub Pages for prototype development on 2026-12-08. Do not commit confidential discussion, private user screenshots, credentials or API keys. All repository history and preview assets are public.
- Publish only validated dist/ via GitHub Pages; do not publish the entire repository. Keep dist/ and node_modules/ out of main. Cloudflare is no longer required for this prototype.
- GitHub Actions on the standard Ubuntu runner builds and tests submitted changes; the owner's local computer independently builds official Android/iOS assets from verified source. Use Node.js 22 and locked dependencies once package-lock.json is committed. Until then, CI may bootstrap a lockfile, but must report this limitation.
- Run npm run test:release and npm run build; do not deploy if either fails. Verify CI outcomes and report unverified steps. Never bypass the asset check; it is not a substitute for reviewing client-side code and secrets.
- Keep game logic and rendering separate; keep screenshot/recording tools modular. Browser testing and screenshot automation must be verified before claiming they work.
- Client-side JavaScript can be inspected; never embed secrets there. Noindex is not access control.

- Mandatory weapon contract: before adding or modifying any destructive weapon, read docs/WEAPON_DAMAGE_RULES.md. All current and future weapons must obey the five local material stages, irreversible cross-weapon depth inheritance, deepest-material render priority, material-appropriate particles and NEW reset. Add cross-weapon regression coverage and do not waive the contract to satisfy legacy tests. This contract supersedes conflicting older weapon-specific notes.

- Scene stacking contract: register every new screen-local canvas in src/scene-layers.ts and apply explicit z-order, never depend on insertion order. Persistent material layers must stay behind physical objects, bugs and live effects; viewport debris stays below the fixed UI. Test mixed-weapon overlap and pointer pass-through. See docs/WEAPON_DAMAGE_RULES.md section 6.

- Mandatory bottom menu artwork contract (owner approved 2026-12-11): read docs/DOCK_ICON_STANDARD.md before adding/replacing a menu icon. Use exactly one independent transparent 256×256 WebP per weapon/utility in src/assets/icons/<button-id>.webp; reference it from the HTML button, preserve localized DOM labels and CSS states. No menu artwork atlas, runtime-drawn substitute or screenshots. Add/replace assets independently and pass the icon regression tests. Do not alter the virtual phone desktop or the gameplay render path for menu artwork changes.

- Mandatory insect death contract: read section 7 of docs/WEAPON_DAMAGE_RULES.md before adding or modifying any weapon or insect death path. All current/future weapons classify the actual final death cause and use the common ground-death brood settlement, never selected weapon or animation. Preserve one-shot, no-recursion, landing and NEW rules; add regression coverage for every new cause.
