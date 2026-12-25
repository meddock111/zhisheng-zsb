import { app, BrowserWindow, Menu, safeStorage, session } from 'electron'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import seedJson from '../../data/question-bank.json'
import transcribedPapersJson from '../../data/transcribed-real-papers.json'
import type { SeedBank } from '../shared/types'
import { registerIpcHandlers } from './ipc'
import { StudyRepository } from './repository'
import { AiService, type AiKeyVault } from './ai'
import { CloudService } from './cloud'
import { CollabService } from './collab'

// Tests and portable runs can isolate all SQLite/Chromium data in one directory.
if (process.env.ZSB_STUDY_DATA_DIR) {
  app.setPath('userData', resolve(process.env.ZSB_STUDY_DATA_DIR))
}

app.setName('知升专升本')
app.setAppUserModelId('cn.zhisheng.zsb')

const gotSingleInstanceLock = app.requestSingleInstanceLock()
if (!gotSingleInstanceLock) {
  app.quit()
}

let mainWindow: BrowserWindow | null = null
let repository: StudyRepository | null = null

function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1480,
    height: 930,
    minWidth: 1180,
    minHeight: 760,
    show: false,
    backgroundColor: '#f5f1e8',
    title: '知升专升本',
    icon: app.isPackaged ? join(process.resourcesPath, 'icon.png') : join(app.getAppPath(), 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      devTools: !app.isPackaged
    }
  })

  window.once('ready-to-show', () => window.show())
  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null
  })

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return window
}

function startAutoBackup(): void {
  if (!repository) return
  try {
    const backupPath = repository.backupNow()
    repository.pruneBackups(14)
    console.info(`[backup] ${backupPath}`)
  } catch (error) {
    // A backup failure must not stop the app from opening its primary database.
    console.error('[backup] failed:', error)
  }
}

if (gotSingleInstanceLock) {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    const dataDir = app.getPath('userData')
    mkdirSync(dataDir, { recursive: true })
    const dbPath = join(dataDir, 'study.db')
    repository = new StudyRepository(dbPath)
    const seeded = repository.ensureSeed(seedJson as unknown as SeedBank)
  console.info(`[database] ${dbPath}; schema=${repository.schemaVersion}; seed inserted=${seeded.inserted}, updated=${seeded.updated}, skipped=${seeded.skipped}, retired=${seeded.retired}`)
    const builtinPapers = repository.ensureBuiltinRealPapers(transcribedPapersJson)
    console.info(`[database] builtin transcribed papers inserted=${builtinPapers.inserted}, updated=${builtinPapers.updated}, skipped=${builtinPapers.skipped}`)

    const keyVault: AiKeyVault = {
      encrypt: (plain) => {
        if (!safeStorage.isEncryptionAvailable()) {
          throw new Error('当前系统安全存储不可用（safeStorage）')
        }
        return safeStorage.encryptString(plain).toString('base64')
      },
      decrypt: (cipher) => safeStorage.decryptString(Buffer.from(cipher, 'base64'))
    }
    const aiService = new AiService(repository, keyVault)
    const cloudService = new CloudService(repository, keyVault)
    const collabService = new CollabService()
    registerIpcHandlers(repository, aiService, cloudService, collabService)
    startAutoBackup()
    Menu.setApplicationMenu(null)

    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback, details) => {
      // Bilibili's official embedded player may request fullscreen when the user
      // clicks the player's fullscreen button. Allow only that permission and
      // only for Bilibili's own player origin; all other permissions stay denied.
      if (permission === 'fullscreen') {
        try {
          const host = new URL((details as { requestingUrl?: string }).requestingUrl ?? '').hostname.toLowerCase()
          callback(host === 'bilibili.com' || host.endsWith('.bilibili.com'))
          return
        } catch {
          // fall through to deny
        }
      }
      callback(false)
    })
    if (app.isPackaged) {
      // Packaged app: no general web access. Only the official Bilibili embed
      // player and its own CDN hosts are allowed for the video classroom.
      const isBilibiliHost = (url: string): boolean => {
        try {
          const host = new URL(url).hostname.toLowerCase()
          return (
            host === 'bilibili.com' ||
            host.endsWith('.bilibili.com') ||
            host.endsWith('.hdslb.com') ||
            host.endsWith('.bilivideo.com') ||
            host.endsWith('.biliapi.net') ||
            host.endsWith('.biliapi.com') ||
            host.endsWith('.akamaized.net') ||
            host.endsWith('.akamaihd.net')
          )
        } catch {
          return false
        }
      }
      session.defaultSession.webRequest.onBeforeRequest(
        { urls: ['http://*/*', 'https://*/*'] },
        (details, callback) => callback({ cancel: !isBilibiliHost(details.url) })
      )
    }
    mainWindow = createMainWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) mainWindow = createMainWindow()
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })

  app.on('before-quit', () => {
    if (repository) {
      try {
        repository.close()
      } catch (error) {
        console.error('[database] close failed:', error)
      }
      repository = null
    }
  })
}
