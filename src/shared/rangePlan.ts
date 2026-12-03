import { LIMITS } from './constants'
import { normalizeDigits } from './digits'
import type { OrderMode, PagePlan, PlanWarning } from './types'

interface Segment {
  start: number
  end: number
}

export function parsePageToken(raw: string): { start: number; end: number } | null {
  const token = normalizeDigits(raw).trim()
  if (!token) return null
  const range = /^(\d+)\s*[-–—]\s*(\d+)$/.exec(token)
  if (range) {
    const start = Number(range[1])
    const end = Number(range[2])
    if (!validToken(start) || !validToken(end)) return null
    return { start, end }
  }
  if (!/^\d+$/.test(token)) return null
  const page = Number(token)
  if (!validToken(page)) return null
  return { start: page, end: page }
}

export function planSingleRange(startRaw: number, endRaw: number, pageCount: number): PagePlan {
  if (!Number.isInteger(startRaw) || !Number.isInteger(endRaw)) {
    return { ok: false, code: 'invalid' }
  }
  if (startRaw > endRaw) return { ok: false, code: 'order' }
  return finish([{ start: startRaw, end: endRaw }], pageCount, 'document')
}

export function planMulti(text: string, pageCount: number, order: OrderMode): PagePlan {
  if (text.length > LIMITS.maxRangeText) return { ok: false, code: 'invalid' }
  const normalized = normalizeDigits(text).replace(/[؛;|\n\r]+/g, ',')
  const tokens = normalized
    .split(/[،,]+/)
    .map((token) => token.trim())
    .filter(Boolean)
  if (tokens.length === 0) return { ok: false, code: 'empty' }
  const segments: Segment[] = []
  for (const token of tokens) {
    const parsed = parsePageToken(token)
    if (!parsed) return { ok: false, code: 'invalid', token }
    if (parsed.start > parsed.end) return { ok: false, code: 'order', token }
    segments.push(parsed)
  }
  return finish(segments, pageCount, order)
}

export function planManual(pages: number[], pageCount: number, order: OrderMode): PagePlan {
  if (pages.length === 0) return { ok: false, code: 'empty' }
  const segments: Segment[] = []
  for (const page of pages) {
    if (!Number.isInteger(page)) return { ok: false, code: 'invalid' }
    segments.push({ start: page, end: page })
  }
  return finish(segments, pageCount, order)
}

export function compactRanges(pages: number[]): string {
  const sorted = [...new Set(pages.filter((page) => Number.isInteger(page) && page > 0))].sort((a, b) => a - b)
  if (sorted.length === 0) return ''
  const parts: string[] = []
  let start = sorted[0]
  let previous = sorted[0]
  for (let index = 1; index <= sorted.length; index += 1) {
    const page = sorted[index]
    if (page === previous + 1) {
      previous = page
      continue
    }
    parts.push(start === previous ? `${start}` : `${start}-${previous}`)
    start = page
    previous = page
  }
  return parts.join('_')
}

function finish(segments: Segment[], pageCount: number, order: OrderMode): PagePlan {
  if (!Number.isInteger(pageCount) || pageCount < 1) return { ok: false, code: 'bounds' }
  for (const segment of segments) {
    if (segment.start < 1 || segment.end > pageCount) return { ok: false, code: 'bounds' }
  }
  const warnings = collectWarnings(segments)
  const pages = order === 'document' ? pagesInDocumentOrder(segments) : pagesInSelectionOrder(segments)
  if (pages.length === 0) return { ok: false, code: 'empty' }
  if (pages.length > LIMITS.maxExportPages) return { ok: false, code: 'too_many' }
  return { ok: true, pages, warnings }
}

function collectWarnings(segments: Segment[]): PlanWarning[] {
  const warnings: PlanWarning[] = []
  const overlaps = new Set<number>()
  for (let left = 0; left < segments.length; left += 1) {
    for (let right = left + 1; right < segments.length; right += 1) {
      const a = segments[left]
      const b = segments[right]
      if (a.start <= b.end && b.start <= a.end) {
        const from = Math.max(a.start, b.start)
        const to = Math.min(a.end, b.end)
        for (let page = from; page <= to; page += 1) overlaps.add(page)
      }
    }
  }
  if (overlaps.size > 0) {
    warnings.push({ code: 'overlap', pages: [...overlaps].sort((a, b) => a - b) })
  }
  const seen = new Set<number>()
  const duplicates = new Set<number>()
  for (const segment of segments) {
    for (let page = segment.start; page <= segment.end; page += 1) {
      if (seen.has(page)) duplicates.add(page)
      seen.add(page)
    }
  }
  if (duplicates.size > 0) {
    warnings.push({ code: 'duplicate', pages: [...duplicates].sort((a, b) => a - b) })
  }
  return warnings
}

function pagesInDocumentOrder(segments: Segment[]): number[] {
  const set = new Set<number>()
  for (const segment of segments) {
    for (let page = segment.start; page <= segment.end; page += 1) set.add(page)
  }
  return [...set].sort((a, b) => a - b)
}

function pagesInSelectionOrder(segments: Segment[]): number[] {
  const seen = new Set<number>()
  const pages: number[] = []
  for (const segment of segments) {
    for (let page = segment.start; page <= segment.end; page += 1) {
      if (seen.has(page)) continue
      seen.add(page)
      pages.push(page)
    }
  }
  return pages
}

function validToken(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= LIMITS.maxPageToken
}
