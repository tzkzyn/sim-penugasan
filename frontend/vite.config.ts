import path from "path"
import { fileURLToPath } from "url"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"
import tailwindcss from "@tailwindcss/vite"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const devCspPlugin = (): Plugin => ({
  name: 'dev-csp-inline-script',
  transformIndexHtml(html, ctx) {
    const extra = ctx.server ? "'unsafe-inline'" : ""
    return html.replace('__CSP_SCRIPT_EXTRA__', extra)
  },
})

const securityHeaders = {
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
}

export default defineConfig({
  base: '/kp-26-sim-penugasan/',
  plugins: [
    react(),
    tailwindcss(),
    devCspPlugin()
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: ['.trycloudflare.com'],
    headers: securityHeaders,
    proxy: {
      '/api': {
        target: 'http://localhost:3001', // ganti sesuai port backend
        changeOrigin: true,
      },
    },
  },
  preview: {
    headers: securityHeaders,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
})