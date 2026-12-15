import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base: './' keeps the production build working from the filesystem / Electron shell.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        // Keep the heavy, rarely-changing libraries in their own long-lived
        // chunks: the app shell updates often, SheetJS/Recharts almost never.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          excel: ['xlsx'],
        },
      },
    },
  },
})
