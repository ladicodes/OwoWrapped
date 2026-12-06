// Serves dist/ applying vercel.json the way Vercel documents it: static files first,
// then rewrites, with matching `headers` added to every response. Local verification
// only — it is not Vercel, so the real preview deployment must still be checked.
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'

const root = new URL('../dist/', import.meta.url).pathname
const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const port = Number(process.env.PORT ?? 4174)
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.json': 'application/json' }
const re = (source) => new RegExp('^' + source + '$')

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  for (const h of config.headers) if (re(h.source).test(path)) for (const { key, value } of h.headers) res.setHeader(key, value)
  let file = normalize(join(root, path))
  if (!file.startsWith(root)) return res.writeHead(400).end()
  const isFile = existsSync(file) && statSync(file).isFile()
  if (!isFile) {
    const rw = config.rewrites.find((r) => re(r.source).test(path))
    if (!rw) return res.writeHead(404).end('not found')
    file = join(root, rw.destination)
  }
  res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream')
  res.writeHead(200).end(readFileSync(file))
}).listen(port, () => console.log(`vercel-like server on http://localhost:${port}`))
