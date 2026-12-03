import type { Settings } from './types'

export const defaultSettings: Settings = {
  language: 'fa',
  theme: 'light',
  defaultOutputDir: null,
  naming: 'ranges',
  afterExport: 'ai-panel',
  showRecents: true,
  defaultOffset: 0,
  previewQuality: 'standard'
}

export function sanitizeSettings(input: unknown): Settings {
  const source = isRecord(input) ? input : {}
  const language = source.language === 'en' ? 'en' : 'fa'
  const theme = source.theme === 'dark' || source.theme === 'system' ? source.theme : 'light'
  const naming = source.naming === 'count' ? 'count' : 'ranges'
  const afterExport =
    source.afterExport === 'open-folder' || source.afterExport === 'open-file' || source.afterExport === 'none'
      ? source.afterExport
      : 'ai-panel'
  const previewQuality = source.previewQuality === 'low' ? 'low' : 'standard'
  const defaultOffset = clampOffset(source.defaultOffset)
  const defaultOutputDir =
    typeof source.defaultOutputDir === 'string' && source.defaultOutputDir.trim().length > 0
      ? source.defaultOutputDir.trim().slice(0, 1024)
      : null
  return {
    language,
    theme,
    defaultOutputDir,
    naming,
    afterExport,
    showRecents: source.showRecents !== false,
    defaultOffset,
    previewQuality
  }
}

export function clampOffset(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(number)) return 0
  if (number > 100_000) return 100_000
  if (number < -100_000) return -100_000
  return number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
