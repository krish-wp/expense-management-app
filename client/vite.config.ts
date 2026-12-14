import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { IncomingMessage, ServerResponse } from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const spaFallbackPlugin = () => ({
  name: 'spa-fallback',
  configureServer(server: any) {
    server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
      const url = req.url || ''

      // Skip API routes - let proxy handle them
      if (url.startsWith('/api')) {
        return next()
      }

      // Skip Vite HMR and internal routes
      if (url.startsWith('/@vite') || url.startsWith('/@fs')) {
        return next()
      }

      // Skip static asset requests (have file extension)
      if (path.extname(url) && !url.endsWith('.html')) {
        return next()
      }

      // Serve index.html for SPA routes
      res.statusCode = 200
      res.setHeader('Content-Type', 'text/html')
      const html = fs.readFileSync(
        path.resolve(import.meta.dirname, 'index.html'),
        'utf-8',
      )
      res.end(html)
    })
  },
})

export default defineConfig({
  plugins: [react(), tailwindcss(), spaFallbackPlugin()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
