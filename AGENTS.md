# Project instructions

- Mobile-first static H5 project; Node.js is a build-time tool only.
- Use TypeScript, Vite, and native WebGL 2. Do not add a third-party rendering engine without approval.
- Cloudflare Workers Builds handles deployment from main using `npm run build` and `npx wrangler deploy`.
- Do not add GitHub Actions workflows without explicit user approval.
- Keep game logic and rendering separate; keep future screenshot/recording tools modular.
- Do not commit credentials, private user screenshots, or store API keys. Keep unreleased gameplay private; verify access protection before deploying actual gameplay.
- Run type checking and build before claiming a change is tested; report any unverified steps.
