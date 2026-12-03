import { create } from 'zustand'
import { defaultSettings } from '@shared/settings'
import type {
  ChapterItem,
  ExportSuccess,
  ExtractMode,
  HistoryItem,
  OrderMode,
  ProgressEvent,
  RecentFile,
  SessionInfo,
  Settings
} from '@shared/types'

export interface SearchHit {
  page: number
  snippet: string
}

export interface ToastItem {
  id: number
  tone: 'info' | 'ok' | 'error'
  text: string
}

export interface AppState {
  booted: boolean
  version: string
  settings: Settings
  theme: 'light' | 'dark'
  view: 'home' | 'workspace'
  session: SessionInfo | null
  docStatus: 'idle' | 'loading' | 'ready' | 'error'
  pageCount: number
  encrypted: boolean
  scanned: boolean
  docError: string | null
  chapters: ChapterItem[]
  outlineChecked: boolean
  page: number
  zoom: number
  fit: 'width' | 'page' | 'custom'
  rotation: 0 | 90 | 180 | 270
  highlightQuery: string
  mode: ExtractMode
  rangeStart: string
  rangeEnd: string
  multiText: string
  manual: number[]
  anchor: number
  order: OrderMode
  offset: number
  history: HistoryItem[]
  recents: RecentFile[]
  toasts: ToastItem[]
  settingsOpen: boolean
  aboutOpen: boolean
  shortcutsOpen: boolean
  exporting: boolean
  progress: ProgressEvent | null
  ai: ExportSuccess | null
  password: { wrong: boolean } | null
  searchStatus: 'idle' | 'running' | 'done'
  searchHits: SearchHit[]
  searchScanned: number
  searchTruncated: boolean
  searchToken: number
  railTab: 'pages' | 'chapters'
  sideWidth: number
  inspectorWidth: number
}

export const useApp = create<AppState>(() => ({
  booted: false,
  version: '1.0.0',
  settings: defaultSettings,
  theme: 'light',
  view: 'home',
  session: null,
  docStatus: 'idle',
  pageCount: 0,
  encrypted: false,
  scanned: false,
  docError: null,
  chapters: [],
  outlineChecked: false,
  page: 1,
  zoom: 1,
  fit: 'width',
  rotation: 0,
  highlightQuery: '',
  mode: 'range',
  rangeStart: '1',
  rangeEnd: '1',
  multiText: '',
  manual: [],
  anchor: 1,
  order: 'document',
  offset: 0,
  history: [],
  recents: [],
  toasts: [],
  settingsOpen: false,
  aboutOpen: false,
  shortcutsOpen: false,
  exporting: false,
  progress: null,
  ai: null,
  password: null,
  searchStatus: 'idle',
  searchHits: [],
  searchScanned: 0,
  searchTruncated: false,
  searchToken: 0,
  railTab: 'pages',
  sideWidth: 248,
  inspectorWidth: 332
}))

let toastSerial = 1

export function toast(tone: ToastItem['tone'], text: string): void {
  const id = toastSerial++
  useApp.setState((state) => ({ toasts: [...state.toasts, { id, tone, text }].slice(-4) }))
  window.setTimeout(() => dismissToast(id), 4200)
}

export function dismissToast(id: number): void {
  useApp.setState((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) }))
}

export function applyTheme(theme: 'light' | 'dark'): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  useApp.setState({ theme })
}

export function applyLanguage(language: Settings['language']): void {
  document.documentElement.lang = language === 'en' ? 'en' : 'fa'
  document.documentElement.dir = language === 'en' ? 'ltr' : 'rtl'
}
