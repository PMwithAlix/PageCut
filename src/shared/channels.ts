export const Ipc = {
  bootSync: 'settings:boot-sync',
  bootstrap: 'app:bootstrap',
  openDialog: 'pdf:open-dialog',
  openPath: 'pdf:open-path',
  closeSession: 'pdf:close-session',
  rememberDoc: 'pdf:remember-doc',
  chooseDir: 'settings:choose-dir',
  updateSettings: 'settings:update',
  clearHistory: 'history:clear',
  removeHistory: 'history:remove',
  exportPdf: 'pdf:export',
  cancelExport: 'pdf:export-cancel',
  exportProgress: 'pdf:export-progress',
  reveal: 'file:reveal',
  getPaths: 'file:paths',
  openOutput: 'file:open-output',
  openExternal: 'app:open-external',
  copyText: 'app:copy-text',
  setTitle: 'window:set-title',
  log: 'app:log',
  menuOpen: 'menu:open',
  menuClose: 'menu:close',
  menuAbout: 'menu:about',
  themeChanged: 'theme:changed'
} as const

export type IpcChannel = (typeof Ipc)[keyof typeof Ipc]
