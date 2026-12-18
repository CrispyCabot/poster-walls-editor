import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: true },
  ...(isSsrBuild && {
    resolve: {
      alias: { '@chrisbridewell/analytics': fileURLToPath(new URL('./src/prerender/analyticsStub.tsx', import.meta.url)) },
    },
  }),
}));
