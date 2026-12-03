export function formatBytes(bytes: number, language: 'fa' | 'en'): string {
  const units = language === 'fa' ? ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت'] : ['B', 'KB', 'MB', 'GB']
  if (!Number.isFinite(bytes) || bytes < 0) return language === 'fa' ? '۰ بایت' : '0 B'
  if (bytes < 1024) return `${Math.round(bytes)} ${units[0]}`
  let value = bytes / 1024
  let unit = 1
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const digits = value >= 10 || unit === 1 ? 0 : 1
  return `${value.toFixed(digits)} ${units[unit]}`
}

export function estimateOutputBytes(sourceBytes: number, outputPages: number, totalPages: number): number {
  if (sourceBytes <= 0 || outputPages <= 0 || totalPages <= 0) return 0
  return Math.max(1024, Math.round((sourceBytes * outputPages) / totalPages))
}

export function printedPage(pdfPage: number, offset: number): number {
  return pdfPage + offset
}

export function pdfPageFromPrinted(printed: number, offset: number): number {
  return printed - offset
}

export function formatPageList(pages: number[], limit = 12): string {
  if (pages.length <= limit) return pages.join('، ')
  return `${pages.slice(0, limit).join('، ')} +${pages.length - limit}`
}
