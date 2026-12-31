// A tiny local server for the demo page and the browser test. Not for production.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' }

export function serve(port = 0) {
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost')
    const file = path.join(root, pathname === '/' ? 'examples/web/index.html' : path.normalize(decodeURIComponent(pathname)))
    const allowed = ['dist', 'examples/web'].some((d) => file.startsWith(path.join(root, d) + path.sep))
    if (!allowed || !existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end('Not found')
    response.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(response)
  })
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` })))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(`Demo: ${(await serve(Number(process.env.PORT) || 4173)).url}`)
