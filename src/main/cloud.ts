import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type {
  CloudConfigInput,
  CloudConfigView,
  CloudDownloadResult,
  CloudTransferResult
} from '../shared/types'
import type { AiKeyVault } from './ai'
import { AppError, StudyRepository } from './repository'

interface StoredCloudConfig {
  endpoint: string
  username: string
  encryptedPassword: string | null
  updatedAt: string
}

const CLOUD_CONFIG_KEY = 'cloud_config'
const REMOTE_FILE = 'zhisheng-study-latest.db'

function text(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function normalizeEndpoint(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '')
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new AppError('VALIDATION_ERROR', '云同步地址必须是 http:// 或 https:// 开头的完整 URL')
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new AppError('VALIDATION_ERROR', '云同步地址只支持 http 或 https')
  }
  return trimmed
}

export class CloudService {
  constructor(
    private readonly repo: StudyRepository,
    private readonly vault: AiKeyVault,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  private readStored(): StoredCloudConfig | null {
    const raw = this.repo.getSettingValue(CLOUD_CONFIG_KEY)
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw) as Partial<StoredCloudConfig>
      if (typeof parsed.endpoint !== 'string' || !parsed.endpoint) return null
      return {
        endpoint: parsed.endpoint,
        username: parsed.username ?? '',
        encryptedPassword: typeof parsed.encryptedPassword === 'string' ? parsed.encryptedPassword : null,
        updatedAt: parsed.updatedAt || ''
      }
    } catch {
      return null
    }
  }

  getConfigView(): CloudConfigView {
    const stored = this.readStored()
    return {
      endpoint: stored?.endpoint ?? '',
      username: stored?.username ?? '',
      hasPassword: Boolean(stored?.encryptedPassword),
      passwordHint: stored?.encryptedPassword
        ? '已保存（系统安全存储加密，界面不回显）'
        : '未配置应用专用密码（如你的 WebDAV 允许无密码访问可留空）',
      updatedAt: stored?.updatedAt || null
    }
  }

  saveConfig(input: CloudConfigInput): CloudConfigView {
    if (!input || typeof input !== 'object') throw new AppError('INVALID_ARGUMENT', '云同步配置不合法')
    const endpoint = normalizeEndpoint(text(input.endpoint, 600))
    if (!endpoint) throw new AppError('VALIDATION_ERROR', '请填写 WebDAV 或兼容网盘的目录 URL')
    const username = text(input.username, 200)
    const current = this.readStored()
    let encryptedPassword = current?.encryptedPassword ?? null
    if (input.clearPassword) encryptedPassword = null
    else if (typeof input.password === 'string' && input.password.trim()) {
      try {
        encryptedPassword = this.vault.encrypt(input.password.trim())
      } catch (error) {
        throw new AppError(
          'CLOUD_KEYSTORE_UNAVAILABLE',
          `系统安全存储不可用，云同步密码未保存：${error instanceof Error ? error.message : String(error)}`
        )
      }
    }
    this.repo.setSettingValue(
      CLOUD_CONFIG_KEY,
      JSON.stringify({ endpoint, username, encryptedPassword, updatedAt: new Date().toISOString() } satisfies StoredCloudConfig)
    )
    return this.getConfigView()
  }

  private requireConfig(): { stored: StoredCloudConfig; password: string } {
    const stored = this.readStored()
    if (!stored) throw new AppError('CLOUD_NOT_CONFIGURED', '请先在“云同步”中填写 WebDAV 目录地址并保存')
    let password = ''
    if (stored.encryptedPassword) {
      try {
        password = this.vault.decrypt(stored.encryptedPassword)
      } catch {
        throw new AppError('CLOUD_PASSWORD_DECRYPT_FAILED', '无法读取云同步密码，请重新填写并保存')
      }
    }
    return { stored, password }
  }

  private remoteUrl(stored: StoredCloudConfig): string {
    return `${stored.endpoint.replace(/\/+$/, '')}/${REMOTE_FILE}`
  }

  private authHeader(username: string, password: string): string {
    return `Basic ${Buffer.from(`${username}:${password}`, 'utf8').toString('base64')}`
  }

  private errorDetail(textValue: string): string {
    return textValue.replace(/\s+/g, ' ').slice(0, 300)
  }

  async uploadBackup(): Promise<CloudTransferResult> {
    const { stored, password } = this.requireConfig()
    const backupPath = this.repo.backupNow()
    const bytes = readFileSync(backupPath)
    const remoteUrl = this.remoteUrl(stored)
    let response: Response
    try {
      response = await this.fetchImpl(remoteUrl, {
        method: 'PUT',
        headers: {
          Authorization: this.authHeader(stored.username, password),
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(bytes.byteLength)
        },
        body: new Uint8Array(bytes),
        signal: AbortSignal.timeout(120000)
      })
    } catch (error) {
      throw new AppError('CLOUD_NETWORK_ERROR', `云同步上传失败：${error instanceof Error ? error.message : String(error)}`)
    }
    if (!response.ok) {
      let detail = ''
      try {
        detail = await response.text()
      } catch {
        // Keep the readable status below.
      }
      throw new AppError(
        'CLOUD_HTTP_ERROR',
        `云同步上传返回 HTTP ${response.status}：${this.errorDetail(detail) || response.statusText || '服务器未提供错误详情'}`
      )
    }
    return {
      ok: true,
      message: `已上传本地 SQLite 快照（${Math.round(bytes.byteLength / 1024)} KB）。其他设备可“下载最新云端备份”后在重启时恢复。`,
      remotePath: remoteUrl,
      bytes: bytes.byteLength
    }
  }

  async downloadBackup(): Promise<CloudDownloadResult> {
    const { stored, password } = this.requireConfig()
    const remoteUrl = this.remoteUrl(stored)
    let response: Response
    try {
      response = await this.fetchImpl(remoteUrl, {
        method: 'GET',
        headers: { Authorization: this.authHeader(stored.username, password) },
        signal: AbortSignal.timeout(120000)
      })
    } catch (error) {
      throw new AppError('CLOUD_NETWORK_ERROR', `云同步下载失败：${error instanceof Error ? error.message : String(error)}`)
    }
    if (!response.ok) {
      let detail = ''
      try {
        detail = await response.text()
      } catch {
        // Keep the readable status below.
      }
      throw new AppError(
        'CLOUD_HTTP_ERROR',
        `云同步下载返回 HTTP ${response.status}：${this.errorDetail(detail) || response.statusText || '服务器未提供错误详情'}`
      )
    }
    const bytes = new Uint8Array(await response.arrayBuffer())
    const signature = Buffer.from(bytes.slice(0, 16)).toString('latin1')
    if (signature !== 'SQLite format 3\u0000') {
      throw new AppError('CLOUD_INVALID_BACKUP', '云端文件不是有效的 SQLite 备份，已拒绝保存到本地')
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const localPath = join(this.repo.backupDir, `cloud-study-${stamp}-${randomUUID().slice(0, 8)}.db`)
    writeFileSync(localPath, bytes)
    return {
      ok: true,
      message: '云端备份已下载到本地 backups 目录；没有覆盖当前学习库。请关闭应用并按 README 的“恢复步骤”手动恢复；恢复前请先备份当前库。',
      localPath
    }
  }
}
