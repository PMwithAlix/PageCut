import type {
  Bootstrap,
  ExportRequest,
  ExportSuccess,
  HistoryItem,
  ProgressEvent,
  Result,
  SessionInfo,
  Settings
} from '@shared/types'
import type { ExternalSite } from '@shared/constants'

export interface PageCutApi {
  getPathForFile: (file: File) => string
  bootstrap: () => Promise<Result<Bootstrap>>
  openDialog: () => Promise<Result<SessionInfo | null>>
  openPath: (filePath: string) => Promise<Result<SessionInfo>>
  closeSession: (sessionId: string) => Promise<Result<boolean>>
  rememberDoc: (sessionId: string, pageCount: number, offset: number) => Promise<Result<boolean>>
  chooseDir: () => Promise<Result<string | null>>
  updateSettings: (patch: Partial<Settings>) => Promise<Result<{ settings: Settings; theme: 'light' | 'dark' }>>
  clearHistory: () => Promise<Result<HistoryItem[]>>
  removeHistory: (id: string) => Promise<Result<HistoryItem[]>>
  exportPdf: (request: ExportRequest) => Promise<Result<{ cancelled: true } | ExportSuccess>>
  cancelExport: () => Promise<Result<boolean>>
  onExportProgress: (callback: (progress: ProgressEvent) => void) => () => void
  reveal: (id: string, target: 'file' | 'folder' | 'source' | 'open') => Promise<Result<boolean>>
  getPaths: (
    id: string
  ) => Promise<Result<{ sourcePath: string; outputPath: string; sourceExists: boolean; outputExists: boolean }>>
  openOutput: (id: string) => Promise<Result<SessionInfo>>
  openExternal: (site: ExternalSite) => Promise<Result<boolean>>
  copyText: (text: string) => Promise<Result<boolean>>
  setTitle: (title: string) => Promise<Result<boolean>>
  log: (message: string, detail?: string) => void
  onMenu: (callback: (action: 'open' | 'close' | 'about') => void) => () => void
  onTheme: (callback: (theme: 'light' | 'dark') => void) => () => void
}
