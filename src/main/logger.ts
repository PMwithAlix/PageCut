import { mkdirSync, renameSync, statSync, appendFileSync } from 'node:fs'
import path from 'node:path'
import { app } from 'electron'

const MAX_BYTES = 1_500_000

export function log(level: 'info' | 'warn' | 'error', message: string, extra?: Record<string, unknown>): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    message: message.slice(0, 500),
    extra: sanitizeExtra(extra)
  })
  try {
    const file = logFile()
    mkdirSync(path.dirname(file), { recursive: true })
    rotate(file)
    appendFileSync(file, `${line}\n`, 'utf8')
  } catch {
    // A logging failure must not take down PDF processing.
  }
}

function logFile(): string {
  return path.join(app.getPath('userData'), 'logs', 'pagecut.log')
}

function rotate(file: string): void {
  try {
    if (statSync(file).size < MAX_BYTES) return
    const previous = path.join(path.dirname(file), 'pagecut.1.log')
    renameSync(file, previous)
  } catch {
    // The log file may not exist yet.
  }
}

function sanitizeExtra(extra: Record<string, unknown> | undefined): Record<string, string | number | boolean> {
  const safe: Record<string, string | number | boolean> = {}
  if (!extra) return safe
  for (const [key, value] of Object.entries(extra)) {
    if (/content|text|password|bytes|snippet|title/i.test(key)) continue
    if (typeof value === 'string') safe[key] = value.slice(0, 300)
    else if (typeof value === 'number' || typeof value === 'boolean') safe[key] = value
  }
  return safe
}
