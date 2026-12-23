import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const server = loadEnv(mode, '.', 'VITE_').VITE_API_URL || 'http://localhost:8000'
  // Online, the app asks its own address and Vercel passes /api on to the server (vercel.json): one
  // connection, and no "may I?" request of the browser before every question. Locally: the server itself.
  const api = server.startsWith('https://') ? '/api' : server
  return {
    plugins: [react(), { name: 'api-address', transformIndexHtml: html => html.replaceAll('__API__', JSON.stringify(api)) }],
    define: {
      __API__: JSON.stringify(api),
      __BUILD__: JSON.stringify(Date.now().toString(36)),       // copies kept on the phone (saved.js) are dropped by a new version
    },
    server: { port: 5173 },
    build: { outDir: 'dist' },
  }
})
