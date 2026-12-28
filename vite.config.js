import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths so the site works from any sub-path,
  // e.g. https://USERNAME.github.io/component-vault/
  base: './',
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks: { firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'] }
      }
    }
  },
  server: { host: true }
});
