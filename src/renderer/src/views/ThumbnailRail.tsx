import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { printedPage } from '@shared/format'
import { translate } from '../i18n'
import { useApp } from '../store'
import { clearThumbs, enqueueThumb, getPdf, makeThumb, thumbUrl } from '../pdf/engine'
import { clickThumb, currentPlan, selectChapter } from '../pdf/actions'

export function ThumbnailRail() {
  const parentRef = useRef<HTMLDivElement>(null)
  const pageCount = useApp((state) => state.pageCount)
  const page = useApp((state) => state.page)
  const tab = useApp((state) => state.railTab)
  const chapters = useApp((state) => state.chapters)
  const outlineChecked = useApp((state) => state.outlineChecked)
  const offset = useApp((state) => state.offset)
  const sessionId = useApp((state) => state.session?.id)
  const quality = useApp((state) => state.settings.previewQuality)
  const language = useApp((state) => state.settings.language)
  const mode = useApp((state) => state.mode)
  const manual = useApp((state) => state.manual)
  const rangeStart = useApp((state) => state.rangeStart)
  const rangeEnd = useApp((state) => state.rangeEnd)
  const multiText = useApp((state) => state.multiText)
  const order = useApp((state) => state.order)
  const t = (key: string, vars?: Record<string, string | number>) => translate(language, key, vars)
  const plan = currentPlan()
  const highlighted = new Set(mode === 'manual' ? manual : plan.ok ? plan.pages : [])

  const virtualizer = useVirtualizer({
    count: pageCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => quality === 'low' ? 150 : 176,
    overscan: 4
  })

  useEffect(() => {
    if (tab === 'pages' && page > 0) virtualizer.scrollToIndex(page - 1, { align: 'auto' })
  }, [page, tab])

  useEffect(() => () => clearThumbs(), [sessionId])

  return (
    <aside className="pane">
      <div className="seg">
        <button aria-pressed={tab === 'pages'} onClick={() => useApp.setState({ railTab: 'pages' })}>{t('rail.pages')}</button>
        <button aria-pressed={tab === 'chapters'} onClick={() => useApp.setState({ railTab: 'chapters' })}>{t('rail.chapters')}</button>
      </div>
      {tab === 'pages' ? (
        <div className="thumbs" ref={parentRef}>
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualizer.getVirtualItems().map((item) => {
              const number = item.index + 1
              return (
                <div key={item.key} style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${item.start}px)` }}>
                  <Thumb
                    page={number}
                    selected={highlighted.has(number)}
                    current={number === page}
                    printed={printedPage(number, offset)}
                    sessionId={sessionId || ''}
                    quality={quality}
                    onClick={(event) => clickThumb(number, event.shiftKey, event.ctrlKey || event.metaKey)}
                  />
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="thumbs">
          {outlineChecked && chapters.length === 0 ? <p className="muted" style={{ padding: 12 }}>{t('rail.emptyChapters')}</p> : null}
          {chapters.map((chapter, index) => (
            <button
              key={`${chapter.title}-${index}`}
              className="chapter"
              style={{ marginInlineStart: 8 + chapter.depth * 12 }}
              disabled={chapter.start == null || chapter.end == null}
              onClick={() => {
                if (chapter.start != null && chapter.end != null) selectChapter(chapter.start, chapter.end)
              }}
            >
              <b>{chapter.title}</b>
              <div className="muted">
                {chapter.start == null || chapter.end == null
                  ? t('rail.noPage')
                  : `${t('status.pdfPage', { page: chapter.start })} – ${chapter.end}`}
              </div>
              <span>{t('rail.extractChapter')}</span>
            </button>
          ))}
        </div>
      )}
    </aside>
  )
}

function Thumb({
  page,
  selected,
  current,
  printed,
  sessionId,
  quality,
  onClick
}: {
  page: number
  selected: boolean
  current: boolean
  printed: number
  sessionId: string
  quality: 'low' | 'standard'
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  const key = `${sessionId}:${page}:${quality}`
  const [src, setSrc] = useState<string | undefined>(() => thumbUrl(key))
  const language = useApp((state) => state.settings.language)

  useEffect(() => {
    const cached = thumbUrl(key)
    if (cached) {
      setSrc(cached)
      return
    }
    let alive = true
    enqueueThumb(async () => {
      const doc = getPdf()
      if (!doc || !alive) return
      const url = await makeThumb(doc, page, key, quality === 'low' ? 96 : 128)
      if (alive && url) setSrc(url)
    })
    return () => {
      alive = false
    }
  }, [key, page, quality])

  return (
    <button className={`thumb ${selected ? 'selected' : ''} ${current ? 'current' : ''}`} onClick={onClick}>
      {src ? <img src={src} alt="" /> : <div className="ph" />}
      <strong>{translate(language, 'status.pdfPage', { page })}</strong>
      <small>{printed >= 1 ? translate(language, 'status.printed', { page: printed }) : translate(language, 'status.beforeText')}</small>
    </button>
  )
}
