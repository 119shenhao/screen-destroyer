# Project instructions

- Mobile-first static H5 project; Node.js is a build-time tool only.
- Use TypeScript, Vite, and native WebGL 2. Do not add a third-party rendering engine without approval.
- Read docs/REQUIREMENTS.md, docs/ARCHITECTURE.md and docs/DECISIONS.md before changing the project; track outstanding work in docs/TASKS.md.
- Keep internal discussion, design, original source, tests and tools in the private main branch. Never put internal material in public/ or publish it to any web host.
- Target policy: Cloudflare is preview-only and deploys prebuilt dist/ without compiling the game. Preserve GitHub-triggered preview deployment via an isolated preview-publish branch containing only validated dist/ and minimal deployment configuration. Do not publish the whole repository.
- AI builds and tests changes before submission; the owner's local computer independently builds official Android/iOS assets from verified source. Use consistent Node.js versions, locked dependencies and commands. Keep dist/ and node_modules/ out of main; only validated release assets may enter preview-publish.
- Run npm run test:release and npm run build; do not publish if either fails. Report unverified steps. Never bypass the asset check; it is not a substitute for reviewing client-side code and secrets.
- Transition: existing Workers Builds remains temporarily in place. Do not change its branch or build command until an actual validated preview artifact is available. Verify the new deployment and access protection before deploying actual gameplay.
- Do not add GitHub Actions workflows without explicit user approval.
- Keep game logic and rendering separate; keep screenshot/recording tools modular.
- Do not commit credentials, private user screenshots or API keys. Client-side JavaScript can be inspected; never embed secrets there. Noindex is not access control.
