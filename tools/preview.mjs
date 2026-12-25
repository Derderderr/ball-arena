import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const port = Number(process.env.PORT || 4173)
createServer(async (req, res) => {
  if (!['/', '/ball-arena.html'].includes(req.url)) return res.writeHead(404).end()
  const body = await readFile('dist/ball-arena.html').catch(() => null)
  if (!body) return res.writeHead(503).end('Run npm run build')
  res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store' }).end(body)
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
