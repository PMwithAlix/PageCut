export type Language = 'fa' | 'en'
export type ThemeSetting = 'light' | 'dark' | 'system'
export type NamingMode = 'ranges' | 'count'
export type AfterExport = 'ai-panel' | 'open-folder' | 'open-file' | 'none'
export type PreviewQuality = 'low' | 'standard'
export type OrderMode = 'document' | 'selection'
export type ExtractMode = 'range' | 'multi' | 'manual'
export type HistoryStatus = 'success' | 'error' | 'cancelled'
export type ExternalSite = 'chatgpt' | 'gemini' | 'notebooklm'

export interface Settings {
  language: Language
  theme: ThemeSetting
  defaultOutputDir: string | null
  naming: NamingMode
  afterExport: AfterExport
  showRecents: boolean
  defaultOffset: number
  previewQuality: PreviewQuality
}

export interface RecentFile {
  path: string
  name: string
  size: number
  pageCount: number | null
  openedAt: string
  offset: number
  exists: boolean
}

export interface HistoryItem {
  id: string
  createdAt: string
  sourceName: string
  sourcePath: string
  outputName: string
  outputPath: string
  rangesLabel: string
  pageCount: number
  outputBytes: number
  status: HistoryStatus
  errorCode?: string
  sourceExists: boolean
  outputExists: boolean
}

export interface SessionInfo {
  id: string
  name: string
  size: number
  url: string
  offset: number
  warning: 'large' | null
}

export interface Bootstrap {
  settings: Settings
  history: HistoryItem[]
  recents: RecentFile[]
  pendingOpen: SessionInfo | null
  version: string
  e2e: boolean
  theme: 'light' | 'dark'
}

export interface ExportRequest {
  sessionId: string
  pages: number[]
  order: OrderMode
  pageCount: number
  suggestedName: string
}

export interface ExportSuccess {
  historyId: string
  fileName: string
  pageCount: number
  bytes: number
  rangesLabel: string
  outputPath: string
}

export interface ProgressEvent {
  phase: 'load' | 'copy' | 'save' | 'verify'
  completed: number
  total: number
}

export type Result<T> = { ok: true; data: T } | { ok: false; code: string; detail?: string }

export interface PlanWarning {
  code: 'duplicate' | 'overlap'
  pages: number[]
}

export interface PlanSuccess {
  ok: true
  pages: number[]
  warnings: PlanWarning[]
}

export interface PlanFailure {
  ok: false
  code: 'empty' | 'invalid' | 'order' | 'bounds' | 'too_many'
  token?: string
}

export type PagePlan = PlanSuccess | PlanFailure

export interface OutlineNode {
  title: string
  page: number | null
  children: OutlineNode[]
}

export interface ChapterItem {
  title: string
  depth: number
  start: number | null
  end: number | null
}
