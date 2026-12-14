import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'supabase-vendor': ['@supabase/supabase-js'],
          'tree-vendor': [
            '@kcesys/react-genealogy',
            'react-d3-tree',
            'reactflow-family-tree',
          ],
        },
      },
    },
  },
});