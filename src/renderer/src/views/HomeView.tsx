import { useState } from 'react'
import { FilePlus } from 'lucide-react'
import { formatBytes } from '@shared/format'
import { translate } from '../i18n'
import { useApp } from '../store'
import { openFromDialog, openFromPath, openSession } from '../pdf/actions'

export function HomeView() {
  const settings = useApp((state) => state.settings)
  const history = useApp((state) => state.history)
  const recents = useApp((state) => state.recents)
  const [active, setActive] = useState(false)
  const t = (key: string, vars?: Record<string, string | number>) => translate(settings.language, key, vars)

  return (
    <main className="home">
      <section className="stack">
        <div
          className={`card drop ${active ? 'active' : ''}`}
          data-testid="dropzone"
          onDragOver={(event) => {
            event.preventDefault()
            setActive(true)
          }}
          onDragLeave={() => setActive(false)}
          onDrop={(event) => {
            event.preventDefault()
            setActive(false)
            const file = event.dataTransfer.files?.[0]
            if (!file) return
            const filePath = window.pagecut.getPathForFile(file)
            void openFromPath(filePath)
          }}
        >
          <FilePlus size={36} />
          <h2>{t('home.dropTitle')}</h2>
          <p>{t('home.dropHint')}</p>
          <button className="btn-primary" data-testid="add-pdf" onClick={() => void openFromDialog()}>
            {t('home.add')}
          </button>
        </div>
        <div className="card guide">
          <strong>{t('home.guideTitle')}</strong>
          <ol>
            <li>{t('home.step1')}</li>
            <li>{t('home.step2')}</li>
            <li>{t('home.step3')}</li>
          </ol>
          <p className="privacy">{t('home.privacy')}</p>
        </div>
      </section>
      <section className="stack">
        {settings.showRecents ? (
          <div className="card" style={{ minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <div className="section-title">{t('home.recentFiles')}</div>
            <div className="list">
              {recents.length === 0 ? <p className="muted" style={{ padding: 14 }}>{t('home.emptyFiles')}</p> : null}
              {recents.map((item) => (
                <button key={item.path} className="row" onClick={() => void openFromPath(item.path)} disabled={!item.exists}>
                  <b>{item.name}</b>
                  <span className="muted">
                    {formatBytes(item.size, settings.language)}
                    {item.pageCount ? ` · ${item.pageCount}` : ''}
                    {!item.exists ? ` · ${t('home.missing')}` : ''}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="card" style={{ minHeight: 0, display: 'flex', flexDirection: 'column', flex: 1 }}>
          <div className="section-title">{t('home.recentOps')}</div>
          <div className="list">
            {history.length === 0 ? <p className="muted" style={{ padding: 14 }}>{t('home.emptyOps')}</p> : null}
            {history.slice(0, 12).map((item) => (
              <button
                key={item.id}
                className="row"
                onClick={() => {
                  if (item.status === 'success' && item.outputExists) void openSessionFromHistory(item.id)
                }}
              >
                <b>{item.outputName || item.sourceName}</b>
                <span className="muted">
                  {item.rangesLabel || '—'} · {item.pageCount} · {new Date(item.createdAt).toLocaleString(settings.language === 'fa' ? 'fa-IR' : 'en-GB')} · {t(`history.${item.status}`)}
                  {item.status === 'success' && !item.outputExists ? ` · ${t('home.missing')}` : ''}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </main>
  )
}

async function openSessionFromHistory(id: string): Promise<void> {
  const result = await window.pagecut.openOutput(id)
  if (result.ok) await openSession(result.data)
}
