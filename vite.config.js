import { defineConfig } from 'vite';

/**
 * Vite configuration. The Rapier "compat" build inlines its WASM, so no
 * special WASM plugin is needed for dev, build or Vercel deployment.
 */
export default defineConfig({
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500, // Three.js + Rapier WASM are legitimately large
  },
});
