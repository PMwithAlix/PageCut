import { useEffect, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { TextLayer } from 'pdfjs-dist'
import { translate } from '../i18n'
import { useApp } from '../store'
import { getPdf, highlightQuery, rememberScale } from '../pdf/engine'

export function PdfViewport() {
  const containerRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textRef = useRef<HTMLDivElement>(null)
  const page = useApp((state) => state.page)
  const zoom = useApp((state) => state.zoom)
  const fit = useApp((state) => state.fit)
  const rotation = useApp((state) => state.rotation)
  const status = useApp((state) => state.docStatus)
  const query = useApp((state) => state.highlightQuery)
  const language = useApp((state) => state.settings.language)
  const docError = useApp((state) => state.docError)
  const [failed, setFailed] = useState(false)
  const [boxes, setBoxes] = useState<Array<{ left: number; top: number; width: number; height: number }>>([])
  const t = (key: string) => translate(language, key)

  useEffect(() => {
    const container = containerRef.current
    const frame = frameRef.current
    const canvas = canvasRef.current
    const textLayer = textRef.current
    const doc = getPdf()
    if (!container || !frame || !canvas || !textLayer || !doc || status !== 'ready') return
    let cancelled = false
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null
    let timer = 0

    const draw = async () => {
      setFailed(false)
      try {
        const pdfPage = await doc.getPage(page)
        if (cancelled) return
        const pageRotation = (((pdfPage.rotate || 0) + rotation) % 360 + 360) % 360
        const base = pdfPage.getViewport({ scale: 1, rotation: pageRotation })
        const availableWidth = Math.max(120, container.clientWidth - 48)
        const availableHeight = Math.max(120, container.clientHeight - 48)
        let scale = zoom
        if (fit === 'width') scale = availableWidth / base.width
        if (fit === 'page') scale = Math.min(availableWidth / base.width, availableHeight / base.height)
        scale = Math.min(4, Math.max(0.2, scale))
        rememberScale(scale)
        const viewport = pdfPage.getViewport({ scale, rotation: pageRotation })
        const ratio = Math.min(window.devicePixelRatio || 1, 2)
        canvas.width = Math.floor(viewport.width * ratio)
        canvas.height = Math.floor(viewport.height * ratio)
        canvas.style.width = `${viewport.width}px`
        canvas.style.height = `${viewport.height}px`
        const context = canvas.getContext('2d')
        if (context) context.direction = 'ltr'
        frame.style.width = `${viewport.width}px`
        frame.style.height = `${viewport.height}px`
        textLayer.replaceChildren()
        task?.cancel()
        task = pdfPage.render({
          canvas,
          viewport,
          transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0]
        })
        await task.promise
        if (cancelled) return
        textLayer.style.setProperty('--total-scale-factor', String(scale))
        await new TextLayer({
          textContentSource: pdfPage.streamTextContent(),
          container: textLayer,
          viewport
        }).render()
        if (cancelled) return
        setBoxes(await highlightQuery(pdfPage, viewport, query))
      } catch (error) {
        const name = error instanceof Error ? error.name : ''
        if (!cancelled && name !== 'RenderingCancelledException') setFailed(true)
      }
    }

    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void draw(), 40)
    }
    schedule()
    const observer = new ResizeObserver(() => {
      if (useApp.getState().fit !== 'custom') schedule()
    })
    observer.observe(container)
    return () => {
      cancelled = true
      task?.cancel()
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [page, zoom, fit, rotation, status, query])

  return (
    <div className="stage" ref={containerRef}>
      {status === 'loading' ? (
        <div className="center-msg"><LoaderCircle className="spin" /><span>{t('status.loading')}</span></div>
      ) : null}
      {status === 'error' ? <div className="center-msg">{t(`error.${docError || 'open'}`)}</div> : null}
      {failed ? <div className="center-msg">{t('viewer.renderError')}</div> : null}
      <div className="page-frame" ref={frameRef} style={{ display: status === 'ready' ? 'block' : 'none' }}>
        <canvas ref={canvasRef} dir="ltr" />
        {boxes.map((box, index) => (
          <span key={index} className="hit" style={{ left: box.left, top: box.top, width: box.width, height: box.height }} />
        ))}
        <div ref={textRef} className="textLayer" dir="ltr" />
      </div>
    </div>
  )
}
