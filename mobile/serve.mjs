#!/usr/bin/env node
/** 局域网服务手机版：node mobile/serve.mjs [port] */
import http from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)))
const port = Number(process.argv[2] || process.env.PORT || 4173)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.pdf': 'application/pdf',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon'
}

const server = http.createServer((request, response) => {
  try {
    let pathname = decodeURIComponent(new URL(request.url || '/', 'http://localhost').pathname)
    if (pathname === '/') pathname = '/index.html'
    const target = normalize(join(ROOT, pathname))
    if (target !== ROOT && !target.startsWith(ROOT + sep)) {
      response.writeHead(403); response.end('forbidden'); return
    }
    if (!existsSync(target) || !statSync(target).isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('not found'); return
    }
    response.writeHead(200, {
      'Content-Type': types[extname(target).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Service-Worker-Allowed': '/'
    })
    createReadStream(target).pipe(response)
  } catch (error) {
    response.writeHead(500); response.end(String(error))
  }
})
server.listen(port, '0.0.0.0', () => {
  console.log(`知升手机版已启动：http://127.0.0.1:${port}/`)
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses || []) {
      if (address.family === 'IPv4' && !address.internal) console.log(`手机同一 Wi-Fi 打开：http://${address.address}:${port}/`)
    }
  }
  console.log('提示：首次打开后若浏览器支持，可在菜单选择“添加到主屏幕 / 安装应用”；之后可离线打开已缓存内容。')
})
