import { BrowserWindow, nativeTheme } from 'electron'
import type { SessionInfo } from '@shared/types'
import { getSettings } from './settingsStore'

let windowRef: BrowserWindow | null = null
let pendingOpen: SessionInfo | null = null

export function setWindow(win: BrowserWindow | null): void {
  windowRef = win
}

export function getWindow(): BrowserWindow | null {
  return windowRef
}

export function setPendingOpen(session: SessionInfo | null): void {
  pendingOpen = session
}

export function takePendingOpen(): SessionInfo | null {
  const value = pendingOpen
  pendingOpen = null
  return value
}

export function resolvedTheme(): 'light' | 'dark' {
  const theme = getSettings().theme
  if (theme === 'dark') return 'dark'
  if (theme === 'light') return 'light'
  return nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
}
