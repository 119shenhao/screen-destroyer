import { defineConfig } from 'vite';
export default defineConfig(({mode})=>({
  base: './',
  // Vite sets NODE_ENV before loading config (development for serve, production for build).
  // Inject a literal at every call site so developer-only branches are dead in official builds.
  define: { __SD_DEVELOPER_BUILD__: JSON.stringify(process.env.NODE_ENV !== 'production' || mode === 'developer-preview') },
  build: {
    target: ['es2020','safari15','ios15'],
    cssTarget: ['safari15','ios15'],
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: { input: mode==='engine-lab' ? {game:'index.html',engine:'engine-lab.html'} : mode==='developer-preview' ? {game:'index.html',acidLab:'acid-lab.html'} : {game:'index.html'} },
  },
}));
