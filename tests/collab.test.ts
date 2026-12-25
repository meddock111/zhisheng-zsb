import { afterEach, describe, expect, it } from 'vitest'
import { CollabService } from '../src/main/collab'
import { emptyBoard } from '../src/shared/board'

let host: CollabService | null = null
let guest: CollabService | null = null

afterEach(async () => {
  await guest?.dispose()
  await host?.dispose()
  guest = null
  host = null
})

describe('局域网协作白板服务', () => {
  it('主机建房、访客用房间码加入；每次画板保存递增 revision 并同步给另一端', async () => {
    host = new CollabService()
    guest = new CollabService()
    const info = await host.startHost(emptyBoard('grid'), '协作白板测试')
    expect(info.code).toMatch(/^\d{6}$/)
    expect(info.url).toContain('/zhisheng-collab')
    const joined = await guest.join(info.url, info.code)
    expect(joined.role).toBe('guest')
    expect(joined.revision).toBe(1)
    expect(joined.board.background).toBe('grid')
    expect(await host.poll()).toBeNull()

    const guestSent = await guest.send(emptyBoard('lines'))
    expect(guestSent.revision).toBe(2)
    const seenByHost = await host.poll()
    expect(seenByHost?.revision).toBe(2)
    expect(seenByHost?.board.background).toBe('lines')
    expect(seenByHost?.role).toBe('host')

    const hostSent = await host.hostPublish(emptyBoard('blank'))
    expect(hostSent.revision).toBe(3)
    const seenByGuest = await guest.poll()
    expect(seenByGuest?.revision).toBe(3)
    expect(seenByGuest?.board.background).toBe('blank')
    expect(await guest.poll()).toBeNull()

    await guest.leave()
    expect(await guest.poll()).toBeNull()
  })

  it('房间码错误会拒绝加入', async () => {
    host = new CollabService()
    guest = new CollabService()
    const info = await host.startHost(emptyBoard('grid'), '房间码测试')
    const wrongCode = info.code === '000000' ? '000001' : '000000'
    await expect(guest.join(info.url, wrongCode)).rejects.toThrow(/加入房间失败/)
  })

  it('浏览器跨域预检 OPTIONS 返回允许的方法和请求头', async () => {
    host = new CollabService()
    const info = await host.startHost(emptyBoard('grid'), 'CORS 测试')
    const response = await fetch(info.url, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://127.0.0.1:4173',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type'
      }
    })
    expect(response.status).toBe(204)
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
    expect(response.headers.get('access-control-allow-methods')).toContain('POST')
    expect(response.headers.get('access-control-allow-headers')?.toLowerCase()).toContain('content-type')
  })
})
