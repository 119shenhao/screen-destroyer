import { defineConfig } from 'vite';

export default defineConfig(({mode})=>({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: { input: mode==='engine-lab' ? {game:'index.html',engine:'engine-lab.html'} : {game:'index.html'} },
  },
}));
