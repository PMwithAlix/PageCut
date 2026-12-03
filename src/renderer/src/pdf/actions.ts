import { LIMITS } from '@shared/constants'
import { formatBytes, formatPageList, pdfPageFromPrinted } from '@shared/format'
import { suggestPdfName } from '@shared/naming'
import { planManual, planMulti, planSingleRange } from '@shared/rangePlan'
import { normalizeDigits } from '@shared/digits'
import type { ExportSuccess, PagePlan, SessionInfo } from '@shared/types'
import { translate } from '../i18n'
import { applyLanguage, applyTheme, toast, useApp } from '../store'
import { clearThumbs, closePdf, getPdf, lastViewScale, loadPdf, nextLoadToken, pageHasText, readOutline } from './engine'

export async function bootstrap(): Promise<void> {
  const result = await window.pagecut.bootstrap()
  if (!result.ok) {
    useApp.setState({ booted: true })
    return
  }
  applyTheme(result.data.theme)
  applyLanguage(result.data.settings.language)
  useApp.setState({
    booted: true,
    version: result.data.version,
    settings: result.data.settings,
    theme: result.data.theme,
    history: result.data.history,
    recents: result.data.recents
  })
  if (result.data.pendingOpen) await openSession(result.data.pendingOpen)
}

export async function refreshLibrary(): Promise<void> {
  const result = await window.pagecut.bootstrap()
  if (!result.ok) return
  useApp.setState({ history: result.data.history, recents: result.data.recents, settings: result.data.settings })
}

export async function openFromDialog(): Promise<void> {
  const result = await window.pagecut.openDialog()
  if (!result.ok) {
    toast('error', translate(useApp.getState().settings.language, `error.${result.code}`))
    return
  }
  if (result.data) await openSession(result.data)
}

export async function openFromPath(filePath: string): Promise<void> {
  const result = await window.pagecut.openPath(filePath)
  if (!result.ok) {
    toast('error', translate(useApp.getState().settings.language, `error.${result.code}`))
    return
  }
  await openSession(result.data)
}

export async function openSession(session: SessionInfo): Promise<void> {
  const previous = useApp.getState().session
  if (previous && previous.id !== session.id) void window.pagecut.closeSession(previous.id)
  await closePdf()
  clearThumbs()
  const token = nextLoadToken()
  useApp.setState({
    view: 'workspace',
    session,
    offset: session.offset,
    docStatus: 'loading',
    pageCount: 0,
    encrypted: false,
    scanned: false,
    docError: null,
    chapters: [],
    outlineChecked: false,
    page: 1,
    zoom: 1,
    fit: 'width',
    rotation: 0,
    highlightQuery: '',
    mode: 'range',
    rangeStart: '1',
    rangeEnd: '1',
    multiText: '',
    manual: [],
    anchor: 1,
    order: 'document',
    searchStatus: 'idle',
    searchHits: [],
    searchScanned: 0,
    searchTruncated: false,
    railTab: 'pages',
    ai: null
  })
  void window.pagecut.setTitle(session.name)
  try {
    const doc = await loadPdf(session.url, token)
    if (useApp.getState().session?.id !== session.id) return
    if (doc.numPages > LIMITS.maxViewPages) {
      await closePdf()
      useApp.setState({ docStatus: 'error', docError: 'too_many_pages' })
      return
    }
    useApp.setState({
      docStatus: 'ready',
      pageCount: doc.numPages,
      rangeEnd: String(doc.numPages)
    })
    void window.pagecut.rememberDoc(session.id, doc.numPages, useApp.getState().offset)
    void pageHasText(doc)
      .then((hasText) => {
        if (useApp.getState().session?.id === session.id) useApp.setState({ scanned: !hasText })
      })
      .catch(() => undefined)
    void readOutline(doc).catch(() => {
      if (useApp.getState().session?.id === session.id) useApp.setState({ chapters: [], outlineChecked: true })
    })
  } catch (error) {
    if (useApp.getState().session?.id !== session.id) return
    const name = error instanceof Error ? error.name : ''
    const code = name === 'PasswordException' ? 'encrypted' : name === 'AbortException' ? 'cancelled' : 'corrupt'
    if (code !== 'cancelled') window.pagecut.log('PDF open failed', name || 'error')
    useApp.setState({ docStatus: 'error', docError: code === 'cancelled' ? 'encrypted' : code })
  }
}

export async function closeDocument(): Promise<void> {
  const session = useApp.getState().session
  if (session) void window.pagecut.closeSession(session.id)
  await closePdf()
  clearThumbs()
  useApp.setState({
    view: 'home',
    session: null,
    docStatus: 'idle',
    pageCount: 0,
    chapters: [],
    ai: null
  })
  void window.pagecut.setTitle('')
  await refreshLibrary()
}

export function currentPlan(state = useApp.getState()): PagePlan {
  if (state.mode === 'range') {
    return planSingleRange(Number(normalizeDigits(state.rangeStart)), Number(normalizeDigits(state.rangeEnd)), state.pageCount)
  }
  if (state.mode === 'multi') return planMulti(state.multiText, state.pageCount, state.order)
  return planManual(state.manual, state.pageCount, state.order)
}

export function goTo(page: number): void {
  const count = useApp.getState().pageCount
  if (count < 1) return
  useApp.setState({ page: Math.min(count, Math.max(1, page)) })
}

export function clickThumb(page: number, shift: boolean, toggle: boolean): void {
  const state = useApp.getState()
  goTo(page)
  if (!shift && !toggle && state.mode !== 'manual') return
  let manual = state.mode === 'manual' ? [...state.manual] : []
  const anchor = state.anchor || page
  if (shift) {
    const from = Math.min(anchor, page)
    const to = Math.max(anchor, page)
    const set = new Set(manual)
    for (let number = from; number <= to; number += 1) set.add(number)
    manual = [...set].sort((a, b) => a - b)
  } else if (toggle) {
    manual = manual.includes(page) ? manual.filter((item) => item !== page) : [...manual, page]
  } else {
    manual = [page]
  }
  useApp.setState({
    mode: 'manual',
    manual,
    anchor: shift ? anchor : page
  })
}

export function clearSelection(): void {
  useApp.setState({ manual: [], multiText: '', mode: 'manual' })
}

export function invertSelection(): void {
  const { pageCount, manual } = useApp.getState()
  const selected = new Set(manual)
  const next: number[] = []
  for (let page = 1; page <= pageCount; page += 1) if (!selected.has(page)) next.push(page)
  useApp.setState({ mode: 'manual', manual: next, anchor: next[0] ?? 1 })
}

export function selectByText(text: string): void {
  const plan = planMulti(text, useApp.getState().pageCount, 'selection')
  const language = useApp.getState().settings.language
  if (!plan.ok) {
    toast('error', planMessage(language, plan))
    return
  }
  useApp.setState({ mode: 'manual', manual: plan.pages, anchor: plan.pages[0] ?? 1 })
}

export function selectChapter(start: number, end: number): void {
  useApp.setState({
    mode: 'range',
    rangeStart: String(start),
    rangeEnd: String(end),
    railTab: 'pages',
    page: start
  })
}

export function changeOffset(offset: number): void {
  const session = useApp.getState().session
  const pageCount = useApp.getState().pageCount
  useApp.setState({ offset })
  if (session && pageCount > 0) void window.pagecut.rememberDoc(session.id, pageCount, offset)
}

export function fillFromPrinted(printedRaw: string, target: 'start' | 'end'): void {
  const printed = Number(normalizeDigits(printedRaw))
  const pdfPage = pdfPageFromPrinted(printed, useApp.getState().offset)
  const language = useApp.getState().settings.language
  if (!Number.isInteger(printed) || pdfPage < 1 || pdfPage > useApp.getState().pageCount) {
    toast('error', translate(language, 'plan.bounds', { token: '' }))
    return
  }
  if (target === 'start') useApp.setState({ rangeStart: String(pdfPage), mode: 'range' })
  else useApp.setState({ rangeEnd: String(pdfPage), mode: 'range' })
}

export async function runExport(): Promise<void> {
  const state = useApp.getState()
  const language = state.settings.language
  if (!state.session || state.docStatus !== 'ready' || state.encrypted || state.exporting) return
  const plan = currentPlan(state)
  if (!plan.ok) {
    toast('error', planMessage(language, plan))
    return
  }
  useApp.setState({ exporting: true, progress: null })
  const result = await window.pagecut.exportPdf({
    sessionId: state.session.id,
    pages: plan.pages,
    order: state.order,
    pageCount: state.pageCount,
    suggestedName: suggestPdfName(state.session.name, plan.pages, state.settings.naming)
  })
  useApp.setState({ exporting: false, progress: null })
  await refreshLibrary()
  if (!result.ok) {
    toast(result.code === 'cancelled' ? 'info' : 'error', translate(language, result.code === 'cancelled' ? 'toast.cancelled' : `error.${result.code}`))
    return
  }
  if ('cancelled' in result.data) {
    toast('info', translate(language, 'toast.cancelled'))
    return
  }
  toast('ok', translate(language, 'toast.exported'))
  const settings = useApp.getState().settings
  if (settings.afterExport === 'ai-panel') useApp.setState({ ai: result.data })
  if (settings.afterExport === 'open-folder') void window.pagecut.reveal(result.data.historyId, 'folder')
  if (settings.afterExport === 'open-file') void window.pagecut.reveal(result.data.historyId, 'open')
}

export async function openAi(item: ExportSuccess): Promise<void> {
  useApp.setState({ ai: item })
}

export function zoomBy(factor: number): void {
  const next = Math.min(4, Math.max(0.25, lastViewScale * factor))
  useApp.setState({ fit: 'custom', zoom: next })
}

export function planMessage(language: 'fa' | 'en', plan: Extract<PagePlan, { ok: false }>): string {
  const token = plan.token ? ` (${plan.token})` : ''
  return translate(language, `plan.${plan.code}`, { token })
}

export function sizeLabel(bytes: number): string {
  return formatBytes(bytes, useApp.getState().settings.language)
}

export function pageList(pages: number[]): string {
  return formatPageList(pages)
}

let searchSerial = 0

export async function runSearch(query: string): Promise<void> {
  const doc = getPdf()
  const token = ++searchSerial
  const trimmed = query.trim()
  useApp.setState({
    highlightQuery: trimmed,
    searchToken: token,
    searchHits: [],
    searchScanned: 0,
    searchTruncated: false,
    searchStatus: trimmed ? 'running' : 'idle'
  })
  if (!doc || !trimmed) return
  const hits: { page: number; snippet: string }[] = []
  const total = Math.min(doc.numPages, LIMITS.maxSearchPages)
  const needle = trimmed.toLowerCase()
  for (let page = 1; page <= total; page += 1) {
    if (useApp.getState().searchToken !== token) return
    const content = await (await doc.getPage(page)).getTextContent()
    const text = content.items.map((item) => ('str' in item ? item.str : '')).join(' ')
    const index = text.toLowerCase().indexOf(needle)
    if (index >= 0) {
      hits.push({
        page,
        snippet: text.slice(Math.max(0, index - 28), index + needle.length + 48).replace(/\s+/g, ' ').trim()
      })
    }
    if (page % 3 === 0 || hits.length >= LIMITS.maxSearchHits) {
      useApp.setState({ searchHits: [...hits], searchScanned: page })
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    if (hits.length >= LIMITS.maxSearchHits) break
  }
  if (useApp.getState().searchToken !== token) return
  useApp.setState({
    searchStatus: 'done',
    searchHits: hits,
    searchScanned: total,
    searchTruncated: total < doc.numPages || hits.length >= LIMITS.maxSearchHits
  })
}
