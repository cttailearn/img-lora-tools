import { exec } from 'node:child_process'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(__dirname, '..', 'dist')

const port = Number(process.env.PORT ?? 4173)
const host = process.env.HOST ?? '127.0.0.1'

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

function resolveRequestPath(url) {
  const u = new URL(url, `http://${host}:${port}`)
  const pathname = decodeURIComponent(u.pathname)
  const cleaned = pathname.replaceAll('\\', '/')
  const normalized = path.posix.normalize(cleaned)
  const safe = normalized.startsWith('../') || normalized === '..' ? '/' : normalized
  return safe === '/' ? '/index.html' : safe
}

function tryOpenBrowser(url) {
  if (process.platform !== 'win32') return
  exec(`start "" "${url}"`)
}

const server = createServer(async (req, res) => {
  const reqUrl = req.url ?? '/'
  const rel = resolveRequestPath(reqUrl).replace(/^\//, '')
  const filePath = path.resolve(distDir, rel)

  if (!filePath.startsWith(distDir)) {
    res.statusCode = 403
    res.end('Forbidden')
    return
  }

  const serveFile = async (p) => {
    const ext = path.extname(p).toLowerCase()
    res.setHeader('Content-Type', mime[ext] ?? 'application/octet-stream')
    res.statusCode = 200
    res.end(await readFile(p))
  }

  try {
    const s = await stat(filePath)
    if (s.isFile()) {
      await serveFile(filePath)
      return
    }
  } catch {}

  try {
    await serveFile(path.join(distDir, 'index.html'))
  } catch {
    res.statusCode = 404
    res.end('Not Found')
  }
})

server.listen(port, host, () => {
  const url = `http://${host}:${port}/`
  console.log(url)
  tryOpenBrowser(url)
})
