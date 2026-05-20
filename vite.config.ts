import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('react-dom') || id.includes('/react/') || id.includes('react-router')) {
              return 'react-vendor';
            }
            if (id.includes('motion')) {
              return 'motion';
            }
            if (id.includes('lucide-react')) {
              return 'icons';
            }
            return 'vendor';
          },
        },
      },
      chunkSizeWarningLimit: 600,
    },
    server: {

      hmr: process.env.DISABLE_HMR !== 'true',
      // proxy: {
      //   '/api': {
      //     target: 'http://192.168.1.154:8007',
      //     changeOrigin: true,
      //     secure: false,
      //     rewrite: (p) => p.replace(/^\/api/, ''),
      //   },
      // },
    },
  };
});
