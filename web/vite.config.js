import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2020',
    rollupOptions: {
      input: { main: resolve(__dirname, 'index.html'), privacy: resolve(__dirname, 'privacy.html'), founders: resolve(__dirname, 'founders/index.html') },
    },
  },
});
