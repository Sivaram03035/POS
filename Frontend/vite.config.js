import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const projectRoot = path.dirname(fileURLToPath(import.meta.url))
const APK_URL_PATH = '/downloads/pos-add-product.apk'
const APK_FILENAME = 'pos-add-product.apk'
const APK_MIME = 'application/vnd.android.package-archive'

function apkDownloadMiddleware(filePath) {
  return (req, res, next) => {
    const pathname = (req.url || '').split('?')[0]
    if (pathname !== APK_URL_PATH || !fs.existsSync(filePath)) return next()

    const stat = fs.statSync(filePath)
    res.statusCode = 200
    res.setHeader('Content-Type', APK_MIME)
    res.setHeader('Content-Disposition', `attachment; filename="${APK_FILENAME}"`)
    res.setHeader('Content-Length', stat.size)
    res.setHeader('Cache-Control', 'no-cache')
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    fs.createReadStream(filePath).on('error', () => res.destroy()).pipe(res)
  }
}

/** Serve the companion APK with the MIME type Android needs, not as a generic zip. */
function apkDownload() {
  return {
    name: 'pos-apk-download',
    configureServer(server) {
      server.middlewares.use(apkDownloadMiddleware(path.join(projectRoot, 'public', APK_URL_PATH)))
    },
    configurePreviewServer(server) {
      server.middlewares.use(apkDownloadMiddleware(path.join(projectRoot, 'dist', APK_URL_PATH)))
    },
  }
}

// base: './' keeps the production build working from the filesystem / Electron shell.
export default defineConfig({
  base: './',
  plugins: [react(), apkDownload()],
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
