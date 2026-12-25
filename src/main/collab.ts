import { randomInt, randomUUID } from 'node:crypto'
import http from 'node:http'
import { networkInterfaces } from 'node:os'
import { validateBoardDocument } from '../shared/board'
import type { BoardDocument, CollabHostInfo, CollabRoomState } from '../shared/types'
import { AppError } from './repository'

interface RoomState {
  code: string
  title: string
  board: BoardDocument
  revision: number
}

interface ClientState {
  url: string
  code: string
  title: string
  board: BoardDocument
  revision: number
}

const MAX_BODY = 48 * 1024 * 1024

function validBoard(board: unknown): asserts board is BoardDocument {
  const error = validateBoardDocument(board)
  if (error) throw new AppError('INVALID_BOARD', `协作画板数据不合法：${error}`)
}

function lanAddress(): string {
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === 'IPv4' && !address.internal) return address.address
    }
  }
  return '127.0.0.1'
}

export class CollabService {
  private server: http.Server | null = null
  private room: RoomState | null = null
  private hostInfo: CollabHostInfo | null = null
  private client: ClientState | null = null
  private hostRevisionSeen = 0

  async startHost(initialBoard: BoardDocument, title: string): Promise<CollabHostInfo> {
    validBoard(initialBoard)
    await this.stopHost()
    await this.leave()
    const code = String(randomInt(100000, 1000000))
    this.room = {
      code,
      title: title.trim().slice(0, 80) || '协作白板',
      board: initialBoard,
      revision: 1
    }
    this.hostRevisionSeen = 1
    this.server = http.createServer((request, response) => {
      void this.handleHttp(request, response)
    })
    await new Promise<void>((resolveListen, reject) => {
      this.server!.once('error', reject)
      this.server!.listen(0, '0.0.0.0', () => resolveListen())
    })
    const address = this.server.address()
    const port = typeof address === 'object' && address ? address.port : 0
    this.hostInfo = {
      url: `http://${lanAddress()}:${port}/zhisheng-collab`,
      code,
      revision: 1
    }
    return this.hostInfo
  }

  private async handleHttp(request: http.IncomingMessage, response: http.ServerResponse): Promise<void> {
    const json = (status: number, payload: unknown): void => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' })
      response.end(JSON.stringify(payload))
    }
    try {
      const parsed = new URL(request.url ?? '/', 'http://127.0.0.1')
      if (parsed.pathname !== '/zhisheng-collab' || !this.room) return json(404, { message: 'not found' })
      // Browser/PWA clients on another origin (e.g. the mobile PWA served from
      // a LAN HTTP port) send a CORS preflight before JSON POSTs. Allow the
      // preflight without breaking the room-code check on actual requests.
      if (request.method === 'OPTIONS') {
        response.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, X-Collab-Code',
          'Access-Control-Max-Age': '600'
        })
        response.end()
        return
      }
      const code = parsed.searchParams.get('code') ?? request.headers['x-collab-code']
      if (code !== this.room.code) return json(403, { message: '房间码不正确' })
      if (request.method === 'GET') {
        return json(200, { board: this.room.board, revision: this.room.revision, title: this.room.title })
      }
      if (request.method === 'POST') {
        let size = 0
        const chunks: Buffer[] = []
        for await (const chunk of request) {
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
          size += buffer.length
          if (size > MAX_BODY) {
            json(413, { message: '画板数据过大' })
            request.destroy()
            return
          }
          chunks.push(buffer)
        }
        const payload = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { board?: unknown; code?: string }
        if (payload.code !== this.room.code) return json(403, { message: '房间码不正确' })
        validBoard(payload.board)
        this.room.board = payload.board
        this.room.revision += 1
        return json(200, { revision: this.room.revision })
      }
      return json(405, { message: 'method not allowed' })
    } catch (error) {
      return json(400, { message: error instanceof Error ? error.message : String(error) })
    }
  }

  async stopHost(): Promise<void> {
    if (!this.server) return
    const server = this.server
    this.server = null
    this.room = null
    this.hostInfo = null
    this.hostRevisionSeen = 0
    await new Promise<void>((resolveClose) => {
      server.close(() => resolveClose())
      setTimeout(() => resolveClose(), 800)
    })
  }

  hostInfoGet(): CollabHostInfo | null {
    return this.hostInfo
  }

  async hostPublish(board: BoardDocument): Promise<{ revision: number; updatedAt: string }> {
    if (!this.room) throw new AppError('COLLAB_NO_HOST', '尚未开启协作房间')
    validBoard(board)
    this.room.board = board
    this.room.revision += 1
    this.hostRevisionSeen = this.room.revision
    if (this.hostInfo) this.hostInfo.revision = this.room.revision
    return { revision: this.room.revision, updatedAt: new Date().toISOString() }
  }

  async join(url: string, code: string): Promise<CollabRoomState> {
    await this.leave()
    const cleanUrl = url.trim().replace(/\/+$/, '')
    if (!/^https?:\/\//i.test(cleanUrl) || !/^\d{6}$/.test(code.trim())) {
      throw new AppError('VALIDATION_ERROR', '请输入主机分享的 http:// 地址和 6 位房间码')
    }
    const response = await fetch(`${cleanUrl}?code=${encodeURIComponent(code.trim())}`, { signal: AbortSignal.timeout(10000) })
    if (!response.ok) throw new AppError('COLLAB_JOIN_FAILED', `加入房间失败（HTTP ${response.status}）`)
    const payload = (await response.json()) as { board?: unknown; revision?: number; title?: string }
    validBoard(payload.board)
    if (!Number.isInteger(payload.revision) || payload.revision! < 1) throw new AppError('COLLAB_BAD_RESPONSE', '房间返回的数据不完整')
    this.client = {
      url: cleanUrl,
      code: code.trim(),
      title: payload.title ?? '协作白板',
      board: payload.board,
      revision: payload.revision!
    }
    return { board: payload.board, revision: this.client.revision, title: this.client.title, role: 'guest', url: cleanUrl }
  }

  async poll(): Promise<CollabRoomState | null> {
    if (this.client) {
      try {
        const response = await fetch(`${this.client.url}?code=${encodeURIComponent(this.client.code)}`, { signal: AbortSignal.timeout(5000) })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const payload = (await response.json()) as { board?: unknown; revision?: number; title?: string }
        validBoard(payload.board)
        if (!Number.isInteger(payload.revision)) throw new Error('revision')
        if (payload.revision! <= this.client.revision) return null
        this.client.board = payload.board
        this.client.revision = payload.revision!
        this.client.title = payload.title ?? this.client.title
        return { board: payload.board, revision: this.client.revision, title: this.client.title, role: 'guest', url: this.client.url }
      } catch (error) {
        throw new AppError('COLLAB_POLL_FAILED', `读取房间更新失败：${error instanceof Error ? error.message : String(error)}`)
      }
    }
    if (this.room) {
      if (this.room.revision <= this.hostRevisionSeen) return null
      this.hostRevisionSeen = this.room.revision
      return { board: this.room.board, revision: this.room.revision, title: this.room.title, role: 'host', url: this.hostInfo?.url ?? '' }
    }
    return null
  }

  async send(board: BoardDocument): Promise<{ revision: number }> {
    validBoard(board)
    if (this.room && this.hostInfo) {
      const updated = await this.hostPublish(board)
      return { revision: updated.revision }
    }
    if (!this.client) throw new AppError('COLLAB_NOT_CONNECTED', '尚未加入协作房间')
    const response = await fetch(`${this.client.url}?code=${encodeURIComponent(this.client.code)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ board, code: this.client.code }),
      signal: AbortSignal.timeout(12000)
    })
    if (!response.ok) throw new AppError('COLLAB_SEND_FAILED', `发送协作画板失败（HTTP ${response.status}）`)
    const payload = (await response.json()) as { revision?: number }
    if (!Number.isInteger(payload.revision)) throw new AppError('COLLAB_BAD_RESPONSE', '房间返回的 revision 不完整')
    this.client.board = board
    this.client.revision = payload.revision!
    return { revision: payload.revision! }
  }

  async leave(): Promise<void> {
    this.client = null
  }

  async dispose(): Promise<void> {
    await this.stopHost()
    await this.leave()
  }
}
