import path from 'node:path'
import { rm } from 'node:fs/promises'
import { utilityProcess, type UtilityProcess } from 'electron'
import { AppError } from '@shared/errors'
import type { ProgressEvent } from '@shared/types'
import { log } from './logger'

interface ActiveJob {
  child: UtilityProcess
  cancelled: boolean
  tempPath: string
}

let active: ActiveJob | null = null

export function isExporting(): boolean {
  return active !== null
}

export function workerEntry(): string {
  const bundled = path.join(__dirname, 'pdfWorker.js')
  return bundled.includes('app.asar') ? bundled.replace('app.asar', 'app.asar.unpacked') : bundled
}

export function runExport(
  inputPath: string,
  tempPath: string,
  pages: number[],
  onProgress: (progress: ProgressEvent) => void
): Promise<{ pageCount: number; bytes: number }> {
  if (active) return Promise.reject(new AppError('busy', 'Another export is running.'))
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(workerEntry(), [], {
      serviceName: 'pagecut-pdf',
      stdio: 'pipe'
    })
    const job: ActiveJob = { child, cancelled: false, tempPath }
    active = job
    let settled = false

    const fail = (error: AppError) => {
      if (settled) return
      settled = true
      active = null
      void rm(tempPath, { force: true }).catch(() => undefined)
      reject(error)
    }
    const succeed = (result: { pageCount: number; bytes: number }) => {
      if (settled) return
      settled = true
      active = null
      resolve(result)
    }

    child.on('message', (message: unknown) => {
      if (!isRecord(message)) return
      if (message.type === 'progress') {
        onProgress({
          phase: message.phase as ProgressEvent['phase'],
          completed: Number(message.completed) || 0,
          total: Number(message.total) || 0
        })
        return
      }
      if (message.type === 'done') {
        succeed({ pageCount: Number(message.pageCount) || pages.length, bytes: Number(message.bytes) || 0 })
        child.kill()
        return
      }
      if (message.type === 'error') {
        const code = typeof message.code === 'string' ? message.code : 'unknown'
        const text = typeof message.message === 'string' ? message.message : 'Export failed'
        child.kill()
        fail(new AppError(isErrorCode(code) ? code : 'unknown', text))
      }
    })
    child.on('exit', (code) => {
      if (settled) return
      if (job.cancelled) fail(new AppError('cancelled', 'The export was cancelled.'))
      else fail(new AppError('unknown', `Extractor stopped unexpectedly (${code ?? 'null'}).`))
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      log('error', 'Extractor stderr', { detail: chunk.toString('utf8') })
    })
    child.postMessage({ type: 'extract', inputPath, outputPath: tempPath, pages })
  })
}

export function cancelExport(): void {
  if (!active) return
  active.cancelled = true
  active.child.postMessage({ type: 'cancel' })
  active.child.kill()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isErrorCode(code: string): code is 'encrypted' | 'corrupt' | 'invalid_range' | 'cancelled' | 'verify_failed' | 'write_failed' | 'disk_full' | 'empty' | 'unknown' {
  return ['encrypted', 'corrupt', 'invalid_range', 'cancelled', 'verify_failed', 'write_failed', 'disk_full', 'empty', 'unknown'].includes(code)
}
