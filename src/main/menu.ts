import { Menu, type BrowserWindow } from 'electron'
import type { Language } from '@shared/types'
import { Ipc } from '@shared/channels'

export function installMenu(win: BrowserWindow, language: Language, packaged: boolean): void {
  const fa = language === 'fa'
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: fa ? 'فایل' : 'File',
      submenu: [
        {
          label: fa ? 'باز کردن PDF' : 'Open PDF',
          accelerator: 'CmdOrCtrl+O',
          click: () => win.webContents.send(Ipc.menuOpen)
        },
        {
          label: fa ? 'بستن سند' : 'Close document',
          accelerator: 'CmdOrCtrl+W',
          click: () => win.webContents.send(Ipc.menuClose)
        },
        { type: 'separator' },
        { label: fa ? 'خروج' : 'Quit', role: 'quit' }
      ]
    },
    {
      label: fa ? 'نمایش' : 'View',
      submenu: [
        { label: fa ? 'تمام‌صفحه' : 'Full screen', role: 'togglefullscreen' },
        { label: fa ? 'بزرگ‌نمایی رابط' : 'Reset zoom', role: 'resetZoom' },
        ...(!packaged ? [{ label: fa ? 'ابزار توسعه' : 'Developer tools', role: 'toggleDevTools' as const }] : [])
      ]
    },
    {
      label: fa ? 'راهنما' : 'Help',
      submenu: [
        {
          label: fa ? 'درباره PageCut' : 'About PageCut',
          click: () => win.webContents.send(Ipc.menuAbout)
        }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
