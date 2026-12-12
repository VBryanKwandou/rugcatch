import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:3020' } },
  define: { 'process.env': {} },
  build: { target: 'es2020', chunkSizeWarningLimit: 1600 },
});
