import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [
    vue(),
    {
      name: 'inline-for-file-protocol',
      apply: 'build',
      async closeBundle() {
        const distDir = path.resolve(process.cwd(), 'dist')
        const htmlPath = path.join(distDir, 'index.html')
        let html = await readFile(htmlPath, 'utf8')

        const styleHrefMatch = html.match(/<link\s+[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/i)
        if (styleHrefMatch) {
          const href = styleHrefMatch[1]
          const cssPath = path.join(distDir, href.replace(/^\.\//, ''))
          const css = await readFile(cssPath, 'utf8')
          html = html.replace(styleHrefMatch[0], () => `<style>${css}</style>`)
        }

        const scriptSrcMatch = html.match(/<script\s+[^>]*type="module"[^>]*src="([^"]+)"[^>]*>\s*<\/script>/i)
        if (scriptSrcMatch) {
          const src = scriptSrcMatch[1]
          const jsPath = path.join(distDir, src.replace(/^\.\//, ''))
          const js = await readFile(jsPath, 'utf8')
          html = html.replace(scriptSrcMatch[0], () => `<script type="module">${js}</script>`)
        }

        html = html.replace(/<link\s+[^>]*rel="modulepreload"[^>]*>\s*/gi, '')

        const iconHrefMatch = html.match(/<link\s+[^>]*rel="icon"[^>]*href="([^"]+)"[^>]*\/?>/i)
        if (iconHrefMatch) {
          const href = iconHrefMatch[1]
          const iconPath = path.join(distDir, href.replace(/^\.\//, ''))
          const icon = await readFile(iconPath, 'utf8')
          const dataUrl = `data:image/svg+xml,${encodeURIComponent(icon)}`
          html = html.replace(iconHrefMatch[0], iconHrefMatch[0].replace(href, dataUrl))
        }

        await writeFile(htmlPath, html, 'utf8')
      },
    },
  ],
  build: {
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
})
