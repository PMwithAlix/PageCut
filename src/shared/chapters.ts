import { LIMITS } from './constants'
import type { ChapterItem, OutlineNode } from './types'

export function chapterItems(nodes: OutlineNode[], pageCount: number): ChapterItem[] {
  const items: ChapterItem[] = []
  let count = 0

  const visit = (list: OutlineNode[], depth: number, inheritedEnd: number) => {
    for (let index = 0; index < list.length; index += 1) {
      if (count >= LIMITS.maxOutlineNodes) return
      const node = list[index]
      const title = cleanTitle(node.title)
      const start = validPage(node.page, pageCount) ? node.page : null
      let end: number | null = null
      if (start != null) {
        const next = nextStart(list, index, start)
        end = next == null ? inheritedEnd : Math.max(start, next - 1)
        if (end > pageCount) end = pageCount
        if (end < start) end = start
      }
      items.push({ title, depth, start, end })
      count += 1
      if (node.children.length > 0) visit(node.children, depth + 1, end ?? inheritedEnd)
    }
  }

  visit(nodes, 0, pageCount)
  return items
}

function nextStart(list: OutlineNode[], index: number, start: number): number | null {
  for (let cursor = index + 1; cursor < list.length; cursor += 1) {
    const page = list[cursor].page
    if (page != null && page > start) return page
  }
  return null
}

function validPage(page: number | null, pageCount: number): page is number {
  return page != null && Number.isInteger(page) && page >= 1 && page <= pageCount
}

function cleanTitle(title: string): string {
  const cleaned = title.replace(/[\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim()
  return (cleaned || '—').slice(0, 300)
}
