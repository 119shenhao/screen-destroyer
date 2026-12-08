# Project instructions

- Mobile-first static H5 project; Node.js is a build-time tool only.
- Use TypeScript, Vite, and native WebGL 2. Do not add a third-party rendering engine without approval.
- Target deployment policy (confirmed 2026-12-08): Cloudflare is a preview-only static host for mobile browser testing. It must not compile the game or run `npm run build`; deploy only prebuilt `dist/` assets.
- AI development environment builds and tests changes before submission; the owner's local computer independently builds the official Android/iOS release assets from verified source. Keep Node.js versions, locked dependencies and build commands consistent. Keep generated `dist/` and `node_modules/` out of source control.
- Transition status: existing Cloudflare Workers Builds configuration remains in place temporarily. Verify AI-side build/test and authorized direct deployment before switching off automatic builds. Do not change deployment settings without owner approval. The confirmed policy is the target, not a claim that migration has already happened.
- Do not add GitHub Actions workflows without explicit user approval.
- Keep game logic and rendering separate; keep future screenshot/recording tools modular.
- Do not commit credentials, private user screenshots, or store API keys. Keep unreleased gameplay private; verify access protection before deploying actual gameplay.
- Run type checking and build before claiming a change is tested; report any unverified steps.
