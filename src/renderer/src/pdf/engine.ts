import {
  getDocument,
  GlobalWorkerOptions,
  PasswordResponses,
  TextLayer,
  Util,
  type PDFDocumentProxy,
  type PDFPageProxy,
  type PageViewport
} from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { LIMITS } from '@shared/constants'
import { chapterItems } from '@shared/chapters'
import type { OutlineNode } from '@shared/types'
import { askPassword } from './passwords'
import { useApp } from '../store'

GlobalWorkerOptions.workerSrc = workerUrl

function assetUrl(folder: string): string {
  if (import.meta.env.PROD) return `pagecut://assets/${folder}/`
  return new URL(`${folder}/`, window.location.href).href
}

let current: PDFDocumentProxy | null = null
let loadToken = 0
export let lastViewScale = 1

export function getPdf(): PDFDocumentProxy | null {
  return current
}

export function rememberScale(scale: number): void {
  lastViewScale = scale
}

export async function closePdf(): Promise<void> {
  loadToken += 1
  const doc = current
  current = null
  if (doc) await doc.loadingTask.destroy().catch(() => undefined)
}

export async function loadPdf(url: string, token: number): Promise<PDFDocumentProxy> {
  let prompted = false
  const task = getDocument({
    url,
    enableXfa: false,
    useSystemFonts: true,
    disableAutoFetch: true,
    rangeChunkSize: 65536,
    cMapUrl: assetUrl('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: assetUrl('standard_fonts'),
    iccUrl: assetUrl('iccs'),
    wasmUrl: assetUrl('wasm')
  })
  task.onPassword = (update: (password: string) => void, reason: number) => {
    prompted = true
    useApp.setState({ encrypted: true })
    void askPassword(reason === PasswordResponses.INCORRECT_PASSWORD).then((value) => {
      if (value == null) {
        void task.destroy()
        return
      }
      update(value)
    })
  }
  const doc = await task.promise
  if (token !== loadToken) {
    await doc.loadingTask.destroy().catch(() => undefined)
    throw new Error('stale')
  }
  if (prompted) useApp.setState({ encrypted: true })
  current = doc
  return doc
}

export function nextLoadToken(): number {
  loadToken += 1
  return loadToken
}

export function activeToken(): number {
  return loadToken
}

export async function readOutline(doc: PDFDocumentProxy): Promise<void> {
  const outline = await doc.getOutline()
  if (!outline || outline.length === 0) {
    useApp.setState({ chapters: [], outlineChecked: true })
    return
  }
  const nodes = await resolveOutline(doc, outline, 0)
  useApp.setState({ chapters: chapterItems(nodes, doc.numPages), outlineChecked: true })
}

async function resolveOutline(
  doc: PDFDocumentProxy,
  items: Awaited<ReturnType<PDFDocumentProxy['getOutline']>>,
  depth: number
): Promise<OutlineNode[]> {
  if (!items || depth > 8) return []
  const nodes: OutlineNode[] = []
  for (const item of items) {
    if (nodes.length >= LIMITS.maxOutlineNodes) break
    nodes.push({
      title: item.title || '',
      page: await destinationPage(doc, item.dest),
      children: await resolveOutline(doc, item.items, depth + 1)
    })
  }
  return nodes
}

async function destinationPage(doc: PDFDocumentProxy, dest: string | unknown[] | null): Promise<number | null> {
  if (!dest) return null
  try {
    const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest
    if (!Array.isArray(explicit) || explicit.length === 0) return null
    const index = await doc.getPageIndex(explicit[0])
    return index + 1
  } catch {
    return null
  }
}

export async function pageHasText(doc: PDFDocumentProxy): Promise<boolean> {
  const page = await doc.getPage(1)
  const content = await page.getTextContent()
  return content.items.some((item) => 'str' in item && item.str.trim().length > 0)
}

export async function renderPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  textLayer: HTMLDivElement,
  viewport: PageViewport,
  ratio: number
): Promise<{ cancel: () => void }> {
  const task = page.render({
    canvas,
    viewport,
    transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0]
  })
  await task.promise
  textLayer.replaceChildren()
  textLayer.style.setProperty('--total-scale-factor', String(viewport.scale))
  const layer = new TextLayer({
    textContentSource: page.streamTextContent(),
    container: textLayer,
    viewport
  })
  await layer.render()
  return { cancel: () => task.cancel() }
}

export interface HighlightBox {
  left: number
  top: number
  width: number
  height: number
}

export async function highlightQuery(page: PDFPageProxy, viewport: PageViewport, query: string): Promise<HighlightBox[]> {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  const content = await page.getTextContent()
  const boxes: HighlightBox[] = []
  for (const item of content.items) {
    if (!('str' in item) || !item.str.toLowerCase().includes(needle)) continue
    const tx = Util.transform(viewport.transform, item.transform)
    const height = Math.max(8, Math.hypot(tx[2], tx[3]))
    boxes.push({
      left: tx[4],
      top: tx[5] - height,
      width: Math.max(8, (item.width || 0) * viewport.scale),
      height
    })
  }
  return boxes
}

const thumbCache = new Map<string, string>()
let thumbActive = 0
const thumbQueue: Array<() => void> = []

export function thumbUrl(key: string): string | undefined {
  const value = thumbCache.get(key)
  if (!value) return undefined
  thumbCache.delete(key)
  thumbCache.set(key, value)
  return value
}

export function clearThumbs(): void {
  for (const url of thumbCache.values()) URL.revokeObjectURL(url)
  thumbCache.clear()
}

export function enqueueThumb(task: () => Promise<void>): void {
  const run = () => {
    thumbActive += 1
    void task().finally(() => {
      thumbActive -= 1
      const next = thumbQueue.shift()
      if (next) next()
    })
  }
  if (thumbActive < 2) run()
  else thumbQueue.push(run)
}

export async function makeThumb(doc: PDFDocumentProxy, pageNumber: number, key: string, width: number): Promise<string | null> {
  const page = await doc.getPage(pageNumber)
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: width / base.width })
  const canvas = document.createElement('canvas')
  canvas.dir = 'ltr'
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  const context = canvas.getContext('2d')
  if (context) context.direction = 'ltr'
  await page.render({ canvas, viewport }).promise
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.72))
  if (!blob) return null
  const url = URL.createObjectURL(blob)
  const previous = thumbCache.get(key)
  if (previous) URL.revokeObjectURL(previous)
  thumbCache.set(key, url)
  while (thumbCache.size > LIMITS.thumbnailCache) {
    const oldest = thumbCache.keys().next().value
    if (!oldest) break
    const oldUrl = thumbCache.get(oldest)
    if (oldUrl) URL.revokeObjectURL(oldUrl)
    thumbCache.delete(oldest)
  }
  return url
}

export { PasswordResponses }
