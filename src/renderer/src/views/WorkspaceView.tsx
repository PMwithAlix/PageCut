import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, RotateCw, Search, X, ZoomIn, ZoomOut } from 'lucide-react'
import { printedPage } from '@shared/format'
import { translate } from '../i18n'
import { useApp } from '../store'
import { closeDocument, goTo, openFromDialog, runSearch, zoomBy } from '../pdf/actions'
import { ThumbnailRail } from './ThumbnailRail'
import { PdfViewport } from './PdfViewport'
import { ExtractPanel } from './ExtractPanel'

export function WorkspaceView() {
  const settings = useApp((state) => state.settings)
  const page = useApp((state) => state.page)
  const pageCount = useApp((state) => state.pageCount)
  const offset = useApp((state) => state.offset)
  const docStatus = useApp((state) => state.docStatus)
  const sideWidth = useApp((state) => state.sideWidth)
  const inspectorWidth = useApp((state) => state.inspectorWidth)
  const searchStatus = useApp((state) => state.searchStatus)
  const searchHits = useApp((state) => state.searchHits)
  const searchScanned = useApp((state) => state.searchScanned)
  const searchTruncated = useApp((state) => state.searchTruncated)
  const manualCount = useApp((state) => state.manual.length)
  const [query, setQuery] = useState('')
  const [jump, setJump] = useState('1')
  const t = (key: string, vars?: Record<string, string | number>) => translate(settings.language, key, vars)
  const rtl = settings.language !== 'en'
  const Prev = rtl ? ChevronRight : ChevronLeft
  const Next = rtl ? ChevronLeft : ChevronRight
  const printed = printedPage(page, offset)

  useEffect(() => setJump(String(page)), [page])

  return (
    <section className="workspace">
      <div className="toolbar">
        <button className="btn-ghost" onClick={() => void openFromDialog()}>{t('action.open')}</button>
        <button className="btn-ghost" onClick={() => void closeDocument()}>{t('action.close')}</button>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void runSearch(query)
          }}
          style={{ display: 'flex', gap: 6, position: 'relative' }}
        >
          <input
            id="page-search"
            type="search"
            value={query}
            placeholder={t('toolbar.search')}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button className="icon-btn" type="submit" title={t('toolbar.search')}>
            <Search size={16} />
          </button>
        </form>
        <button className="icon-btn" title={t('toolbar.prev')} onClick={() => goTo(page - 1)}><Prev size={18} /></button>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            goTo(Number(jump))
          }}
        >
          <input
            className="ltr"
            type="number"
            min={1}
            max={pageCount || 1}
            value={jump}
            aria-label={t('unit.page')}
            onChange={(event) => setJump(event.target.value)}
          />
        </form>
        <button className="icon-btn" title={t('toolbar.next')} onClick={() => goTo(page + 1)}><Next size={18} /></button>
        <span className="muted" data-testid="page-count">{pageCount ? t('toolbar.pages', { current: page, total: pageCount }) : '—'}</span>
        <div className="spacer" />
        <button className="icon-btn" title={t('toolbar.zoomOut')} onClick={() => zoomBy(1 / 1.15)}><ZoomOut size={16} /></button>
        <button className="icon-btn" title={t('toolbar.zoomIn')} onClick={() => zoomBy(1.15)}><ZoomIn size={16} /></button>
        <button className="btn-ghost" onClick={() => useApp.setState({ fit: 'width' })}>{t('toolbar.fitWidth')}</button>
        <button className="btn-ghost" onClick={() => useApp.setState({ fit: 'page' })}>{t('toolbar.fitPage')}</button>
        <button
          className="icon-btn"
          title={t('toolbar.rotate')}
          onClick={() => {
            const rotation = useApp.getState().rotation
            useApp.setState({ rotation: (((rotation + 90) % 360) as 0 | 90 | 180 | 270) })
          }}
        >
          <RotateCw size={16} />
        </button>
      </div>
      {searchStatus !== 'idle' ? (
        <div className="search-pop">
          <div className="section-title">
            <span>
              {searchStatus === 'running'
                ? t('search.running', { page: searchScanned })
                : searchHits.length === 0
                  ? t('search.empty')
                  : t('search.done', { count: searchHits.length })}
            </span>
            <button className="icon-btn" onClick={() => useApp.setState({ searchStatus: 'idle', highlightQuery: '' })}><X size={14} /></button>
          </div>
          {searchHits.map((hit, index) => (
            <button key={`${hit.page}-${index}`} onClick={() => goTo(hit.page)}>
              <b>{hit.page}</b>
              <div className="muted">{hit.snippet}</div>
            </button>
          ))}
          {searchTruncated ? <p className="muted" style={{ padding: 8 }}>{t('search.truncated')}</p> : null}
        </div>
      ) : null}
      <div className="work" style={{ ['--side' as string]: `${sideWidth}px`, ['--inspector' as string]: `${inspectorWidth}px` }}>
        <ThumbnailRail />
        <Splitter
          onDrag={(delta) => {
            const next = Math.min(420, Math.max(190, sideWidth + (rtl ? -delta : delta)))
            useApp.setState({ sideWidth: next })
          }}
        />
        <PdfViewport />
        <Splitter
          onDrag={(delta) => {
            const next = Math.min(480, Math.max(280, inspectorWidth + (rtl ? delta : -delta)))
            useApp.setState({ inspectorWidth: next })
          }}
        />
        <ExtractPanel />
      </div>
      <footer className="statusbar">
        <span>{docStatus === 'ready' ? t('status.ready') : docStatus === 'loading' ? t('status.loading') : t(`error.${useApp.getState().docError || 'open'}`)}</span>
        <span>·</span>
        <span>{t('status.pdfPage', { page })}</span>
        <span>·</span>
        <span>{printed >= 1 ? t('status.printed', { page: printed }) : t('status.beforeText')}</span>
        <span>·</span>
        <span>{t('status.selected', { count: manualCount })}</span>
      </footer>
    </section>
  )
}

function Splitter({ onDrag }: { onDrag: (delta: number) => void }) {
  const last = useRef(0)
  return (
    <div
      className="splitter"
      onPointerDown={(event) => {
        last.current = event.clientX
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
        const delta = event.clientX - last.current
        last.current = event.clientX
        onDrag(delta)
      }}
    />
  )
}
