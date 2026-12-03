import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import { defaultSettings, sanitizeSettings } from '@shared/settings'
import type { Settings } from '@shared/types'
import { log } from './logger'

let cache: Settings | null = null

export function getSettings(): Settings {
  if (cache) return cache
  try {
    const raw = readFileSync(settingsFile(), 'utf8')
    cache = sanitizeSettings(JSON.parse(raw))
  } catch {
    cache = { ...defaultSettings }
  }
  return cache
}

export function updateSettings(patch: unknown): Settings {
  const current = getSettings()
  const next = sanitizeSettings({ ...current, ...(isRecord(patch) ? patch : {}) })
  cache = next
  persist(next)
  return next
}

function persist(settings: Settings): void {
  try {
    const file = settingsFile()
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(settings, null, 2), 'utf8')
  } catch (error) {
    log('error', 'Could not save settings', { code: error instanceof Error ? error.name : 'error' })
  }
}

function settingsFile(): string {
  return path.join(app.getPath('userData'), 'settings.json')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
