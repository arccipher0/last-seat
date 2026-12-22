import { createServer } from 'node:http'
import { mkdirSync, realpathSync } from 'node:fs'
import { open, realpath } from 'node:fs/promises'
import { extname, join, sep, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'
import { openBoxOffice } from './src/booking/store.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const root = realpathSync(join(here, 'public'))
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

function json(res, { status, ...data }) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

async function body(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new Error('JSON required')
  }
  let text = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    text += chunk
    if (text.length > 4096) throw new Error('Body too large')
  }
  const obj = JSON.parse(text)
  if (!obj || Array.isArray(obj) || typeof obj !== 'object') throw new Error('Object required')
  return obj
}

async function api(req, res, path, store) {
  const route = path.match(/^\/api\/shows(?:\/([^/]+)(\/reservations)?)?$/)
  if (!route || (route[1] && !uuid.test(route[1])))
    return json(res, { status: 404, error: 'missing' })
  const [, show, reservation] = route
  const method = show && !reservation ? 'GET' : 'POST'
  if (req.method !== method) {
    res.setHeader('Allow', method)
    return json(res, { status: 405, error: 'method' })
  }
  if (method === 'GET') return json(res, store.availability(show))
  const data = await body(req).catch(() => null)
  if (!data || Object.keys(data).length !== (show ? 2 : 0)) {
    return json(res, { status: 400, error: 'invalid' })
  }
  if (!show) return json(res, store.createShow())
  const { key, seat } = data
  if (typeof key !== 'string' || !uuid.test(key)) return json(res, { status: 400, error: 'invalid' })
  return json(res, store.reserve(show, key.toLowerCase(), seat))
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.mp4': 'audio/mp4',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.opus': 'audio/ogg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
}

async function asset(req, res, path) {
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
  if (path === '/') path = '/index.html'
  const type = types[extname(path).toLowerCase()]
  if (!type || path.includes('/.') || path.includes('\0')) return res.writeHead(404).end()
  const file = await realpath(join(root, path)).catch(() => '')
  if (!file.startsWith(root + sep)) return res.writeHead(404).end()
  const fd = await open(file, 'r')
  try {
    const info = await fd.stat()
    if (!info.isFile()) return res.writeHead(404).end()
    const { size, mtimeMs } = info
    const tag = '"' + size + '-' + mtimeMs + '"'
    res.setHeader('ETag', tag)
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Accept-Ranges', 'bytes')
    if (req.headers['if-none-match'] === tag) return res.writeHead(304).end()
    let start = 0,
      end = size - 1
    const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/)
    if (range) {
      start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
      if (range[1] && range[2]) end = Math.min(end, Number(range[2]))
      if (start > end) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end()
      res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size)
    }
    res.writeHead(range ? 206 : 200, { 'Content-Type': type, 'Content-Length': end - start + 1 })
    if (req.method === 'HEAD' || !size) return res.end()
    await pipeline(fd.createReadStream({ start, end }), res)
  } finally {
    await fd.close()
  }
}

export function boxOfficeServer(database) {
  const store = openBoxOffice(database)
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    const host = req.headers.host
    const port = req.socket.localPort
    if (
      !['127.0.0.1:' + port, 'localhost:' + port].includes(host) ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)
    ) {
      return res.writeHead(403).end()
    }
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://' + host).pathname)
      if (path.startsWith('/api/')) await api(req, res, path, store)
      else await asset(req, res, path)
    } catch (err) {
      if (res.destroyed || res.headersSent) return
      if (err instanceof URIError || err.code === 'ERR_INVALID_URL') return res.writeHead(400).end()
      console.error(err)
      json(res, { status: 503, error: 'unavailable' })
    }
  })
  server.on('close', store.close)
  return server
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folder = join(here, 'private/booking')
  mkdirSync(folder, { recursive: true })
  const server = boxOfficeServer(join(folder, 'box-office.sqlite'))
  server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => {
    console.log('LAST SEAT  http://127.0.0.1:' + server.address().port + '/')
  })
}
