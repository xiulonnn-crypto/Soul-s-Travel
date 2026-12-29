import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

function atlasMetaPlugin({ isPublicMode, allowIndex }) {
  let outDir = 'dist'
  let rootDir = '.'
  return {
    name: 'atlas-meta-plugin',
    configResolved(config) {
      rootDir = config.root
      outDir = config.build.outDir
    },
    transformIndexHtml(html) {
      if (isPublicMode && !allowIndex) {
        return html.replace(
          '</head>',
          '  <meta name="robots" content="noindex,nofollow" />\n</head>',
        )
      }
      return html
    },
    closeBundle() {
      if (!isPublicMode) return
      const resolvedOut = path.resolve(rootDir, outDir)
      const indexFile = path.join(resolvedOut, 'index.html')
      const fallbackFile = path.join(resolvedOut, '404.html')
      if (fs.existsSync(indexFile)) {
        fs.copyFileSync(indexFile, fallbackFile)
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_')
  const isPublicMode = env.VITE_PUBLIC_MODE === 'true'
  const allowIndex = env.VITE_ALLOW_INDEX === 'true'
  const base = env.VITE_BASE || '/'
  if (base.startsWith('.')) {
    throw new Error(`VITE_BASE must be an absolute path starting with "/" (got "${base}")`)
  }
  return {
    base,
    plugins: [react(), atlasMetaPlugin({ isPublicMode, allowIndex })],
    server: {
      // Avoid relying on a local DNS entry for localhost when starting Vite.
      host: '127.0.0.1',
      port: 5000,
      strictPort: true,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:5002',
          changeOrigin: true,
        },
      },
    },
  }
})
