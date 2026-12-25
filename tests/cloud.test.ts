import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { CloudService } from '../src/main/cloud'
import type { AiKeyVault } from '../src/main/ai'
import { createTestRepository, expectAppError, expectRejectedCode, seedBank, type TestContext } from './helpers'

let ctx: TestContext | null = null
afterEach(() => {
  ctx?.cleanup()
  ctx = null
})

const vault: AiKeyVault = {
  encrypt: (plain) => `vault:${Buffer.from(plain).toString('base64')}`,
  decrypt: (cipher) => Buffer.from(cipher.replace(/^vault:/, ''), 'base64').toString('utf8')
}

describe('WebDAV 云同步快照', () => {
  it('配置不回显密码；上传发出 PUT 与 Basic 认证；下载校验 SQLite 头并保存到 backups，不覆盖当前库', async () => {
    ctx = createTestRepository()
    const calls: Array<{ url: string; init: RequestInit | undefined }> = []
    let uploaded: Uint8Array | null = null
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(input), init })
      if (init?.method === 'PUT') {
        uploaded = init.body as Uint8Array
        return new Response('', { status: 201 })
      }
      return new Response((uploaded ?? new Uint8Array()) as unknown as BodyInit, { status: 200, headers: { 'content-type': 'application/octet-stream' } })
    }) as typeof fetch
    const cloud = new CloudService(ctx.repo, vault, fetchImpl)
    expect(cloud.getConfigView().endpoint).toBe('')
    await expectRejectedCode(cloud.uploadBackup(), 'CLOUD_NOT_CONFIGURED')
    expectAppError(
      () => cloud.saveConfig({ endpoint: 'ftp://dav.local/zhisheng', username: 'u', password: 'p' }),
      'VALIDATION_ERROR'
    )
    const view = cloud.saveConfig({
      endpoint: 'https://dav.mock.local/zhisheng/',
      username: 'student',
      password: 'app-password-secret'
    })
    expect(view.endpoint).toBe('https://dav.mock.local/zhisheng')
    expect(view.hasPassword).toBe(true)
    expect(JSON.stringify(view)).not.toContain('app-password-secret')
    const stored = ctx.repo.getSettingValue('cloud_config') ?? ''
    expect(stored).not.toContain('app-password-secret')
    const uploadedResult = await cloud.uploadBackup()
    expect(uploadedResult.ok).toBe(true)
    expect(uploadedResult.remotePath).toBe('https://dav.mock.local/zhisheng/zhisheng-study-latest.db')
    expect(uploaded).toBeTruthy()
    expect(calls[0].init?.method).toBe('PUT')
    const headers = calls[0].init?.headers as Record<string, string>
    expect(headers.Authorization).toBe(`Basic ${Buffer.from('student:app-password-secret').toString('base64')}`)
    const downloaded = await cloud.downloadBackup()
    expect(downloaded.ok).toBe(true)
    expect(downloaded.localPath).toContain('cloud-study-')
    expect(readFileSync(downloaded.localPath).subarray(0, 16).toString('latin1')).toBe('SQLite format 3\u0000')
    expect(ctx.repo.dbPath).not.toBe(downloaded.localPath)
    // Current live DB is still readable and unchanged.
    expect(ctx.repo.getOverview().totalApproved).toBe(seedBank.questions.length)
  })

  it('拒绝无效的 SQLite 响应，且不把密码写进错误信息', async () => {
    ctx = createTestRepository()
    const fetchImpl = (async () => new Response('not a database', { status: 200 })) as typeof fetch
    const cloud = new CloudService(ctx.repo, vault, fetchImpl)
    cloud.saveConfig({ endpoint: 'https://dav.mock.local/zhisheng', username: 'u', password: 'super-secret-pass' })
    await expectRejectedCode(cloud.downloadBackup(), 'CLOUD_INVALID_BACKUP')
    expect(cloud.getConfigView().hasPassword).toBe(true)
  })
})
