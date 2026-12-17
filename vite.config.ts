import { defineConfig } from 'vite';
export default defineConfig(({mode})=>({
  base: './',
  build: {
    target: ['es2020','safari15','ios15'],
    cssTarget: ['safari15','ios15'],
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: { input: mode==='engine-lab' ? {game:'index.html',engine:'engine-lab.html'} : mode==='developer-preview' ? {game:'index.html',acidLab:'acid-lab.html'} : {game:'index.html'} },
  },
}));
