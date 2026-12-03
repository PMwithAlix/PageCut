import { LIMITS } from './constants'
import { compactRanges } from './rangePlan'
import type { NamingMode } from './types'

export function baseNameFromFile(fileName: string): string {
  const withoutExt = fileName.replace(/\.pdf$/i, '')
  const cleaned = withoutExt
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ /g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
  return (cleaned || 'document').slice(0, LIMITS.maxNameLength)
}

export function suggestPdfName(fileName: string, pages: number[], naming: NamingMode = 'ranges'): string {
  const base = baseNameFromFile(fileName)
  const unique = [...new Set(pages)].sort((a, b) => a - b)
  if (naming === 'count' || unique.length === 0) {
    return `${base}_${Math.max(unique.length, pages.length)}pages.pdf`
  }
  const label = compactRanges(unique)
  if (label.length === 0 || label.length > LIMITS.maxLabelLength) {
    return `${base}_${unique.length}pages.pdf`
  }
  return `${base}_Pages_${label}.pdf`
}

export function sanitizeFileName(name: string): string {
  const trimmed = name.trim() || 'document.pdf'
  const withExt = /\.pdf$/i.test(trimmed) ? trimmed : `${trimmed}.pdf`
  return withExt
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 180)
}
