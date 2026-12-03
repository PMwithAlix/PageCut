import { useState } from 'react'
import { LIMITS } from '@shared/constants'
import { estimateOutputBytes, formatBytes, printedPage } from '@shared/format'
import { normalizeDigits } from '@shared/digits'
import { translate } from '../i18n'
import { useApp } from '../store'
import {
  changeOffset,
  clearSelection,
  currentPlan,
  fillFromPrinted,
  invertSelection,
  pageList,
  planMessage,
  runExport,
  selectByText
} from '../pdf/actions'

export function ExtractPanel() {
  const state = useApp()
  const language = state.settings.language
  const t = (key: string, vars?: Record<string, string | number>) => translate(language, key, vars)
  const plan = currentPlan(state)
  const [printed, setPrinted] = useState('')
  const [manualText, setManualText] = useState('')
  const estimate = state.session && plan.ok ? estimateOutputBytes(state.session.size, plan.pages.length, state.pageCount) : 0
  const start = Number(normalizeDigits(state.rangeStart))
  const end = Number(normalizeDigits(state.rangeEnd))
  const printedRange =
    Number.isInteger(start) && Number.isInteger(end)
      ? `${printedPage(start, state.offset)}–${printedPage(end, state.offset)}`
      : '—'

  return (
    <aside className="pane inspector">
      <h2>{t('extract.title')}</h2>
      <div className="seg">
        {(['range', 'multi', 'manual'] as const).map((mode) => (
          <button key={mode} aria-pressed={state.mode === mode} onClick={() => useApp.setState({ mode })}>
            {t(`extract.mode.${mode}`)}
          </button>
        ))}
      </div>

      {state.mode === 'range' ? (
        <>
          <div className="pair">
            <label className="field">
              {t('extract.start')}
              <input className="ltr" data-testid="range-start" value={state.rangeStart} onChange={(event) => useApp.setState({ rangeStart: event.target.value })} />
            </label>
            <label className="field">
              {t('extract.end')}
              <input className="ltr" data-testid="range-end" value={state.rangeEnd} onChange={(event) => useApp.setState({ rangeEnd: event.target.value })} />
            </label>
          </div>
          <p className="muted">{t('extract.printedOf', { value: printedRange })}</p>
        </>
      ) : null}

      {state.mode === 'multi' ? (
        <label className="field">
          {t('extract.multiHint')}
          <textarea className="ltr" value={state.multiText} onChange={(event) => useApp.setState({ multiText: event.target.value })} />
        </label>
      ) : null}

      {state.mode === 'manual' ? (
        <>
          <p className="muted">{t('extract.manualHint')}</p>
          <div className="actions">
            <button className="btn-ghost" onClick={clearSelection}>{t('extract.clear')}</button>
            <button className="btn-ghost" onClick={invertSelection}>{t('extract.invert')}</button>
          </div>
          <label className="field">
            {t('extract.byNumber')}
            <input className="ltr" value={manualText} placeholder="2, 5, 8-12" onChange={(event) => setManualText(event.target.value)} />
          </label>
          <button className="btn-ghost" onClick={() => selectByText(manualText)}>{t('action.apply')}</button>
        </>
      ) : null}

      <label className="field">
        {t('extract.order')}
        <select value={state.order} onChange={(event) => useApp.setState({ order: event.target.value as 'document' | 'selection' })}>
          <option value="document">{t('extract.order.document')}</option>
          <option value="selection">{t('extract.order.selection')}</option>
        </select>
      </label>

      <label className="field">
        {t('extract.offset')}
        <input
          className="ltr"
          type="number"
          value={state.offset}
          onChange={(event) => changeOffset(Number(event.target.value))}
        />
      </label>
      <p className="muted">{t('extract.offsetHelp', { printed: 1 + state.offset, offset: state.offset })}</p>
      <label className="field">
        {t('extract.printedInput')}
        <input className="ltr" value={printed} onChange={(event) => setPrinted(event.target.value)} />
      </label>
      <div className="actions">
        <button className="btn-ghost" onClick={() => fillFromPrinted(printed, 'start')}>{t('extract.convert')}</button>
      </div>

      {state.session?.warning === 'large' ? <div className="banner warn">{t('extract.large')}</div> : null}
      {state.encrypted ? <div className="banner warn">{t('extract.encrypted')}</div> : null}
      {state.scanned ? <div className="banner">{t('extract.scanned')}</div> : null}
      {state.docStatus === 'ready' && plan.ok
        ? plan.warnings.map((warning) => (
            <div key={warning.code} className="banner warn">{t(`warn.${warning.code}`, { pages: pageList(warning.pages) })}</div>
          ))
        : null}
      {state.docStatus === 'ready' && !plan.ok ? <div className="banner warn">{planMessage(language, plan)}</div> : null}

      <div className="count" data-testid="output-pages">{plan.ok ? t('extract.outputCount', { count: plan.pages.length }) : t('extract.outputCount', { count: 0 })}</div>
      <div className="muted">{plan.ok ? t('extract.estimate', { size: formatBytes(estimate, language) }) : ''}</div>
      <p className="note">{t('extract.note')}</p>
      <p className="muted">{t('extract.limits', { count: LIMITS.maxExportPages })}</p>
      <button
        className="btn-primary"
        data-testid="export"
        disabled={!plan.ok || state.encrypted || state.docStatus !== 'ready' || state.exporting}
        onClick={() => void runExport()}
      >
        {t('action.export')}
      </button>
    </aside>
  )
}
