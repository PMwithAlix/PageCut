import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import { LIMITS } from '@shared/constants'
import type { HistoryItem, HistoryStatus, RecentFile } from '@shared/types'
import { log } from './logger'

interface StoredHistory {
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
}

interface StoredRecent {
  path: string
  name: string
  size: number
  pageCount: number | null
  openedAt: string
  offset: number
}

export function listHistory(): HistoryItem[] {
  return readHistory().map((item) => ({
    ...item,
    sourceExists: safeExists(item.sourcePath),
    outputExists: item.outputPath ? safeExists(item.outputPath) : false
  }))
}

export function addHistory(entry: Omit<StoredHistory, 'id' | 'createdAt'>): HistoryItem {
  const items = readHistory()
  const next: StoredHistory = {
    ...entry,
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString()
  }
  items.unshift(next)
  writeHistory(items.slice(0, LIMITS.maxHistory))
  return { ...next, sourceExists: safeExists(next.sourcePath), outputExists: next.outputPath ? safeExists(next.outputPath) : false }
}

export function clearHistory(): void {
  writeHistory([])
}

export function removeHistory(id: string): void {
  writeHistory(readHistory().filter((item) => item.id !== id))
}

export function findHistory(id: string): HistoryItem | undefined {
  return listHistory().find((item) => item.id === id)
}

export function listRecents(): RecentFile[] {
  return readRecents().map((item) => ({ ...item, exists: safeExists(item.path) }))
}

export function touchRecent(entry: Omit<StoredRecent, 'openedAt'>): void {
  const items = readRecents().filter((item) => item.path.toLowerCase() !== entry.path.toLowerCase())
  items.unshift({ ...entry, openedAt: new Date().toISOString() })
  writeRecents(items.slice(0, LIMITS.maxRecents))
}

export function findRecent(filePath: string): StoredRecent | undefined {
  return readRecents().find((item) => item.path.toLowerCase() === filePath.toLowerCase())
}

export function updateRecent(filePath: string, patch: { pageCount?: number | null; offset?: number }): void {
  const items = readRecents()
  const item = items.find((entry) => entry.path.toLowerCase() === filePath.toLowerCase())
  if (!item) return
  if (patch.pageCount !== undefined) item.pageCount = patch.pageCount
  if (patch.offset !== undefined) item.offset = patch.offset
  writeRecents(items)
}

function readHistory(): StoredHistory[] {
  try {
    const parsed = JSON.parse(readFileSync(historyFile(), 'utf8')) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isHistory)
  } catch {
    return []
  }
}

function writeHistory(items: StoredHistory[]): void {
  writeJson(historyFile(), items)
}

function readRecents(): StoredRecent[] {
  try {
    const parsed = JSON.parse(readFileSync(recentsFile(), 'utf8')) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isRecent)
  } catch {
    return []
  }
}

function writeRecents(items: StoredRecent[]): void {
  writeJson(recentsFile(), items)
}

function writeJson(file: string, value: unknown): void {
  try {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(value, null, 2), 'utf8')
  } catch (error) {
    log('error', 'Could not save local data', { code: error instanceof Error ? error.name : 'error' })
  }
}

function historyFile(): string {
  return path.join(app.getPath('userData'), 'history.json')
}

function recentsFile(): string {
  return path.join(app.getPath('userData'), 'recents.json')
}

function safeExists(filePath: string): boolean {
  if (!filePath || filePath.length > 4096) return false
  try {
    return existsSync(filePath)
  } catch {
    return false
  }
}

function isHistory(value: unknown): value is StoredHistory {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.sourceName === 'string' &&
    typeof value.sourcePath === 'string' &&
    typeof value.outputName === 'string' &&
    typeof value.outputPath === 'string' &&
    typeof value.rangesLabel === 'string' &&
    typeof value.pageCount === 'number' &&
    typeof value.outputBytes === 'number' &&
    (value.status === 'success' || value.status === 'error' || value.status === 'cancelled')
  )
}

function isRecent(value: unknown): value is StoredRecent {
  if (!isRecord(value)) return false
  return typeof value.path === 'string' && typeof value.name === 'string' && typeof value.size === 'number'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
