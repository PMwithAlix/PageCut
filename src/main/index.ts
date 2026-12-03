import path from 'node:path'
import { app, BrowserWindow, nativeTheme, protocol } from 'electron'
import { Ipc } from '@shared/channels'
import { installMenu } from './menu'
import { registerIpc } from './ipc'
import { log } from './logger'
import { openPdf } from './openPdf'
import { handlePdfRequest } from './protocol'
import { getSettings } from './settingsStore'
import { cancelExport } from './extractJob'
import { resolvedTheme, setPendingOpen, setWindow } from './runtime'

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'pagecut',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true
    }
  }
])

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  app.whenReady().then(() => {
    void start()
  })
}

async function start(): Promise<void> {
  app.setAppUserModelId('app.pagecut.desktop')
  nativeTheme.themeSource = getSettings().theme === 'system' ? 'system' : getSettings().theme
  registerIpc()
  protocol.handle('pagecut', handlePdfRequest)
  hardenSessions()
  await openArg()
  createWindow()
  nativeTheme.on('updated', () => {
    BrowserWindow.getAllWindows()[0]?.webContents.send(Ipc.themeChanged, resolvedTheme())
  })
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
  app.on('window-all-closed', () => {
    app.quit()
  })
  app.on('before-quit', () => {
    cancelExport()
  })
  app.on('render-process-gone', (_event, _contents, details) => {
    log('error', 'Renderer stopped', { reason: details.reason })
  })
  app.on('child-process-gone', (_event, details) => {
    log('error', 'Child process stopped', { reason: details.reason, type: details.type })
  })
}

function createWindow(): void {
  const dark = resolvedTheme() === 'dark'
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: dark ? '#10141a' : '#e6e9ee',
    title: 'PageCut',
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      devTools: !app.isPackaged
    }
  })
  setWindow(win)
  installMenu(win, getSettings().language, app.isPackaged)
  win.on('closed', () => setWindow(null))
  win.once('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault()
  })
  win.webContents.on('will-attach-webview', (event) => event.preventDefault())
  win.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false)
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

function hardenSessions(): void {
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })
}

async function openArg(): Promise<void> {
  const index = process.argv.indexOf('--open')
  const filePath = index >= 0 ? process.argv[index + 1] : undefined
  if (!filePath) return
  try {
    setPendingOpen(await openPdf(filePath))
  } catch (error) {
    log('error', 'Could not open the requested PDF', { code: error instanceof Error ? error.name : 'error' })
  }
}
