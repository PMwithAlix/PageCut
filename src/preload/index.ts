import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { Ipc } from '@shared/channels'
import type { PageCutApi } from './api'

const api: PageCutApi = {
  getPathForFile: (file) => webUtils.getPathForFile(file),
  bootstrap: () => ipcRenderer.invoke(Ipc.bootstrap),
  openDialog: () => ipcRenderer.invoke(Ipc.openDialog),
  openPath: (filePath) => ipcRenderer.invoke(Ipc.openPath, { filePath }),
  closeSession: (sessionId) => ipcRenderer.invoke(Ipc.closeSession, { sessionId }),
  rememberDoc: (sessionId, pageCount, offset) => ipcRenderer.invoke(Ipc.rememberDoc, { sessionId, pageCount, offset }),
  chooseDir: () => ipcRenderer.invoke(Ipc.chooseDir),
  updateSettings: (patch) => ipcRenderer.invoke(Ipc.updateSettings, patch),
  clearHistory: () => ipcRenderer.invoke(Ipc.clearHistory),
  removeHistory: (id) => ipcRenderer.invoke(Ipc.removeHistory, { id }),
  exportPdf: (request) => ipcRenderer.invoke(Ipc.exportPdf, request),
  cancelExport: () => ipcRenderer.invoke(Ipc.cancelExport),
  onExportProgress: (callback) => {
    const listener = (_event: unknown, progress: Parameters<typeof callback>[0]) => callback(progress)
    ipcRenderer.on(Ipc.exportProgress, listener)
    return () => ipcRenderer.removeListener(Ipc.exportProgress, listener)
  },
  reveal: (id, target) => ipcRenderer.invoke(Ipc.reveal, { id, target }),
  getPaths: (id) => ipcRenderer.invoke(Ipc.getPaths, { id }),
  openOutput: (id) => ipcRenderer.invoke(Ipc.openOutput, { id }),
  openExternal: (site) => ipcRenderer.invoke(Ipc.openExternal, { site }),
  copyText: (text) => ipcRenderer.invoke(Ipc.copyText, { text }),
  setTitle: (title) => ipcRenderer.invoke(Ipc.setTitle, { title }),
  log: (message, detail) => ipcRenderer.send(Ipc.log, { message, detail }),
  onMenu: (callback) => {
    const open = () => callback('open')
    const close = () => callback('close')
    const about = () => callback('about')
    ipcRenderer.on(Ipc.menuOpen, open)
    ipcRenderer.on(Ipc.menuClose, close)
    ipcRenderer.on(Ipc.menuAbout, about)
    return () => {
      ipcRenderer.removeListener(Ipc.menuOpen, open)
      ipcRenderer.removeListener(Ipc.menuClose, close)
      ipcRenderer.removeListener(Ipc.menuAbout, about)
    }
  },
  onTheme: (callback) => {
    const listener = (_event: unknown, theme: 'light' | 'dark') => callback(theme)
    ipcRenderer.on(Ipc.themeChanged, listener)
    return () => ipcRenderer.removeListener(Ipc.themeChanged, listener)
  }
}

contextBridge.exposeInMainWorld('pagecut', api)

const boot = ipcRenderer.sendSync(Ipc.bootSync) as { theme?: 'light' | 'dark'; language?: 'fa' | 'en' }
if (boot?.theme === 'dark') document.documentElement.classList.add('dark')
document.documentElement.lang = boot?.language === 'en' ? 'en' : 'fa'
document.documentElement.dir = boot?.language === 'en' ? 'ltr' : 'rtl'
