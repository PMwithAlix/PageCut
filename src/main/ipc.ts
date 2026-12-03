import path from 'node:path'
import { statfs } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { app, clipboard, dialog, ipcMain, nativeTheme, shell } from 'electron'
import { EXTERNAL_SITES, LIMITS, type ExternalSite } from '@shared/constants'
import { Ipc } from '@shared/channels'
import { AppError, toAppError } from '@shared/errors'
import { sanitizeFileName } from '@shared/naming'
import { compactRanges } from '@shared/rangePlan'
import { clampOffset } from '@shared/settings'
import type { ExportSuccess, OrderMode, ProgressEvent } from '@shared/types'
import { replaceFile } from '@pdf/replaceFile'
import { cancelExport, isExporting, runExport } from './extractJob'
import { addHistory, clearHistory, findHistory, listHistory, listRecents, removeHistory, updateRecent } from './library'
import { log } from './logger'
import { installMenu } from './menu'
import { openPdf, publishSession } from './openPdf'
import { getWindow, resolvedTheme, takePendingOpen } from './runtime'
import { getSettings, updateSettings } from './settingsStore'
import { closeSession, getSession, updateSession } from './sessions'

type ExportResult = { cancelled: true } | ExportSuccess

export function registerIpc(): void {
  ipcMain.on(Ipc.bootSync, (event) => {
    const settings = getSettings()
    event.returnValue = { theme: resolvedTheme(), language: settings.language }
  })

  handle(Ipc.bootstrap, () => ({
    settings: getSettings(),
    history: listHistory(),
    recents: listRecents(),
    pendingOpen: takePendingOpen(),
    version: app.getVersion(),
    e2e: isE2e(),
    theme: resolvedTheme()
  }))

  handle(Ipc.openDialog, async () => {
    const options = {
      title: 'PageCut',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      properties: ['openFile'] as ['openFile']
    }
    const win = getWindow()
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null
    return openPdf(result.filePaths[0])
  })

  handle(Ipc.openPath, async (payload) => {
    const filePath = readString(payload, 'filePath')
    if (!filePath) throw new AppError('not_pdf', 'A file path is required.')
    return openPdf(filePath)
  })

  handle(Ipc.closeSession, (payload) => {
    const sessionId = readString(payload, 'sessionId')
    if (sessionId) closeSession(sessionId)
    return true
  })

  handle(Ipc.rememberDoc, (payload) => {
    const sessionId = readString(payload, 'sessionId')
    const session = getSession(sessionId)
    if (!session) throw new AppError('no_session', 'The document is no longer open.')
    const record = isRecord(payload) ? payload : {}
    const pageCount = Number(record.pageCount)
    const offset = clampOffset(record.offset)
    updateSession(session.id, {
      pageCount: Number.isInteger(pageCount) ? pageCount : undefined,
      offset
    })
    updateRecent(session.path, {
      pageCount: Number.isInteger(pageCount) ? pageCount : session.pageCount,
      offset
    })
    return true
  })

  handle(Ipc.chooseDir, async () => {
    const options = { properties: ['openDirectory', 'createDirectory'] as ['openDirectory', 'createDirectory'] }
    const win = getWindow()
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null
    const dir = result.filePaths[0]
    updateSettings({ defaultOutputDir: dir })
    refreshMenu()
    return dir
  })

  handle(Ipc.updateSettings, (payload) => {
    const next = updateSettings(payload)
    nativeTheme.themeSource = next.theme === 'system' ? 'system' : next.theme
    refreshMenu()
    return { settings: next, theme: resolvedTheme() }
  })

  handle(Ipc.clearHistory, () => {
    clearHistory()
    return []
  })

  handle(Ipc.removeHistory, (payload) => {
    const id = readString(payload, 'id')
    if (id) removeHistory(id)
    return listHistory()
  })

  handle(Ipc.exportPdf, (payload) => exportPdf(payload))

  handle(Ipc.cancelExport, () => {
    cancelExport()
    return true
  })

  handle(Ipc.reveal, async (payload) => {
    const item = requireHistory(payload)
    const target = readString(payload, 'target')
    const filePath = target === 'source' ? item.sourcePath : item.outputPath
    if (!filePath || !existsSync(filePath)) throw new AppError('not_found', 'The file is no longer available.')
    if (target === 'folder' || target === 'open') {
      const error = await shell.openPath(target === 'folder' ? path.dirname(filePath) : filePath)
      if (error) throw new AppError('no_access', 'The path could not be opened.')
      return true
    }
    shell.showItemInFolder(filePath)
    return true
  })

  handle(Ipc.getPaths, (payload) => {
    const item = requireHistory(payload)
    return {
      sourcePath: item.sourcePath,
      outputPath: item.outputPath,
      sourceExists: item.sourceExists,
      outputExists: item.outputExists
    }
  })

  handle(Ipc.openOutput, async (payload) => {
    const item = requireHistory(payload)
    if (!item.outputExists) throw new AppError('not_found', 'The output file is no longer available.')
    return openPdf(item.outputPath)
  })

  handle(Ipc.openExternal, async (payload) => {
    const site = readString(payload, 'site') as ExternalSite
    const url = EXTERNAL_SITES[site]
    if (!url) throw new AppError('unknown', 'Unknown destination.')
    await shell.openExternal(url)
    return true
  })

  handle(Ipc.copyText, (payload) => {
    const text = readString(payload, 'text')
    if (!text || text.length > LIMITS.maxIpcString) throw new AppError('unknown', 'Nothing to copy.')
    clipboard.writeText(text)
    return true
  })

  handle(Ipc.setTitle, (payload) => {
    const title = readString(payload, 'title')?.replace(/[\u0000-\u001F]/g, '').slice(0, 180)
    getWindow()?.setTitle(title ? `PageCut — ${title}` : 'PageCut')
    return true
  })

  ipcMain.on(Ipc.log, (_event, payload) => {
    const message = readString(payload, 'message') ?? 'renderer'
    const detail = readString(payload, 'detail')
    log('error', message.slice(0, LIMITS.maxLogLength), detail ? { detail: detail.slice(0, 300) } : undefined)
  })
}

async function exportPdf(payload: unknown): Promise<ExportResult> {
  if (isExporting()) throw new AppError('busy', 'Another export is running.')
  const session = getSession(readString(payload, 'sessionId'))
  if (!session) throw new AppError('no_session', 'The document is no longer open.')
  const pages = sanitizePages(isRecord(payload) ? payload.pages : undefined, isRecord(payload) ? payload.order : undefined)
  const suggested = sanitizeFileName(readString(payload, 'suggestedName') || 'document.pdf')
  const outputPath = await chooseOutput(suggested)
  if (!outputPath) return { cancelled: true }
  if (path.resolve(outputPath).toLowerCase() === path.resolve(session.path).toLowerCase()) {
    throw new AppError('write_failed', 'Choose a different output file from the source PDF.')
  }
  const directory = path.dirname(outputPath)
  if (!existsSync(directory)) throw new AppError('not_found', 'The output folder does not exist.')
  await assertFreeSpace(directory, estimateBytes(session.size, pages.length, session.pageCount))

  const tempPath = `${outputPath}.pagecut-tmp`
  const win = getWindow()
  try {
    const result = await runExport(session.path, tempPath, pages, (progress) => {
      win?.webContents.send(Ipc.exportProgress, progress satisfies ProgressEvent)
    })
    await replaceFile(tempPath, outputPath)
    const rangesLabel = compactRanges(pages).replace(/_/g, ', ')
    const history = addHistory({
      sourceName: session.name,
      sourcePath: session.path,
      outputName: path.basename(outputPath),
      outputPath,
      rangesLabel,
      pageCount: result.pageCount,
      outputBytes: result.bytes,
      status: 'success'
    })
    return {
      historyId: history.id,
      fileName: history.outputName,
      pageCount: result.pageCount,
      bytes: result.bytes,
      rangesLabel,
      outputPath
    }
  } catch (error) {
    const { rm } = await import('node:fs/promises')
    await rm(tempPath, { force: true }).catch(() => undefined)
    await rm(`${tempPath}.part`, { force: true }).catch(() => undefined)
    const appError = toAppError(error)
    if (appError.code !== 'cancelled') {
      addHistory({
        sourceName: session.name,
        sourcePath: session.path,
        outputName: path.basename(outputPath),
        outputPath: '',
        rangesLabel: compactRanges(pages).replace(/_/g, ', '),
        pageCount: pages.length,
        outputBytes: 0,
        status: 'error',
        errorCode: appError.code
      })
    } else {
      addHistory({
        sourceName: session.name,
        sourcePath: session.path,
        outputName: path.basename(outputPath),
        outputPath: '',
        rangesLabel: compactRanges(pages).replace(/_/g, ', '),
        pageCount: pages.length,
        outputBytes: 0,
        status: 'cancelled',
        errorCode: 'cancelled'
      })
    }
    throw appError
  }
}

async function chooseOutput(suggestedName: string): Promise<string | null> {
  if (isE2e()) {
    const { mkdir } = await import('node:fs/promises')
    const directory = process.env.PAGECUT_E2E_OUT || path.join(app.getPath('temp'), 'pagecut-e2e')
    await mkdir(directory, { recursive: true })
    return path.join(directory, suggestedName)
  }
  const settings = getSettings()
  const preferred =
    settings.defaultOutputDir && existsSync(settings.defaultOutputDir) ? settings.defaultOutputDir : app.getPath('documents')
  const options = {
    title: 'PageCut',
    defaultPath: path.join(preferred, suggestedName),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
    properties: ['createDirectory', 'showOverwriteConfirmation'] as ['createDirectory', 'showOverwriteConfirmation']
  }
  const win = getWindow()
  const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
  if (result.canceled || !result.filePath) return null
  const filePath = result.filePath.toLowerCase().endsWith('.pdf') ? result.filePath : `${result.filePath}.pdf`
  if (filePath.length > 4096 || filePath.includes('\0')) throw new AppError('write_failed', 'The output path is not valid.')
  return filePath
}

async function assertFreeSpace(directory: string, needed: number): Promise<void> {
  try {
    const space = await statfs(directory)
    const free = Number(space.bavail) * Number(space.bsize)
    if (Number.isFinite(free) && free > 0 && free < needed) {
      throw new AppError('disk_full', 'Not enough free disk space for the output file.')
    }
  } catch (error) {
    if (error instanceof AppError) throw error
  }
}

function estimateBytes(sourceBytes: number, outputPages: number, pageCount: number | null): number {
  const total = pageCount && pageCount > 0 ? pageCount : outputPages
  return Math.ceil(sourceBytes * (outputPages / Math.max(total, 1)) * 1.25) + 1_048_576
}

function sanitizePages(value: unknown, orderValue: unknown): number[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > LIMITS.maxExportPages) {
    throw new AppError('invalid_range', 'The page selection is not valid.')
  }
  const order: OrderMode = orderValue === 'selection' ? 'selection' : 'document'
  const seen = new Set<number>()
  const pages: number[] = []
  for (const item of value) {
    if (!Number.isInteger(item) || item < 1 || item > LIMITS.maxPageToken) {
      throw new AppError('invalid_range', 'A page number is not valid.')
    }
    if (seen.has(item)) continue
    seen.add(item)
    pages.push(item)
  }
  if (order === 'document') pages.sort((a, b) => a - b)
  if (pages.length === 0) throw new AppError('invalid_range', 'No pages were selected.')
  return pages
}

function requireHistory(payload: unknown) {
  const id = readString(payload, 'id')
  const item = id ? findHistory(id) : undefined
  if (!item) throw new AppError('not_found', 'The history item was not found.')
  return item
}

function refreshMenu(): void {
  const win = getWindow()
  if (!win) return
  installMenu(win, getSettings().language, app.isPackaged)
  win.webContents.send(Ipc.themeChanged, resolvedTheme())
}

function handle(channel: string, fn: (payload: unknown) => unknown): void {
  ipcMain.handle(channel, async (_event, payload) => {
    try {
      return { ok: true as const, data: await fn(payload) }
    } catch (error) {
      const appError = toAppError(error)
      log(appError.code === 'cancelled' ? 'info' : 'error', appError.message, { code: appError.code, channel })
      return { ok: false as const, code: appError.code, detail: appError.message }
    }
  })
}

function isE2e(): boolean {
  return !app.isPackaged && process.env.PAGECUT_E2E === '1'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function readString(payload: unknown, key: string): string | null {
  if (!isRecord(payload)) return null
  const value = payload[key]
  return typeof value === 'string' ? value : null
}
