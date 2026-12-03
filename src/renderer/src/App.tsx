import { useEffect } from 'react'
import { BookOpen, Moon, Settings, Sun } from 'lucide-react'
import { translate } from './i18n'
import { applyTheme, dismissToast, useApp } from './store'
import { bootstrap, closeDocument, openFromDialog, runExport, zoomBy } from './pdf/actions'
import { answerPassword } from './pdf/passwords'
import { HomeView } from './views/HomeView'
import { WorkspaceView } from './views/WorkspaceView'
import { Dialogs } from './views/Dialogs'

export function App() {
  const booted = useApp((state) => state.booted)
  const view = useApp((state) => state.view)
  const settings = useApp((state) => state.settings)
  const theme = useApp((state) => state.theme)
  const session = useApp((state) => state.session)
  const toasts = useApp((state) => state.toasts)
  const t = (key: string, vars?: Record<string, string | number>) => translate(settings.language, key, vars)

  useEffect(() => {
    void bootstrap()
    const stopMenu = window.pagecut.onMenu((action) => {
      if (action === 'open') void openFromDialog()
      if (action === 'close') void closeDocument()
      if (action === 'about') useApp.setState({ aboutOpen: true })
    })
    const stopTheme = window.pagecut.onTheme((next) => applyTheme(next))
    const stopProgress = window.pagecut.onExportProgress((progress) => {
      if (useApp.getState().exporting) useApp.setState({ progress })
    })
    return () => {
      stopMenu()
      stopTheme()
      stopProgress()
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      if (event.key === 'Escape') {
        if (useApp.getState().password) {
          answerPassword(null)
          return
        }
        useApp.setState({ settingsOpen: false, aboutOpen: false, shortcutsOpen: false, ai: null, searchStatus: 'idle' })
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'o') {
        event.preventDefault()
        void openFromDialog()
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'w') {
        event.preventDefault()
        void closeDocument()
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault()
        void runExport()
      }
      if (typing) return
      if ((event.ctrlKey || event.metaKey) && (event.key === '=' || event.key === '+')) {
        event.preventDefault()
        zoomBy(1.15)
      }
      if ((event.ctrlKey || event.metaKey) && event.key === '-') {
        event.preventDefault()
        zoomBy(1 / 1.15)
      }
      if ((event.ctrlKey || event.metaKey) && event.key === '0') {
        event.preventDefault()
        useApp.setState({ fit: 'width' })
      }
      if ((event.ctrlKey || event.metaKey) && event.key === '1') {
        event.preventDefault()
        useApp.setState({ fit: 'page' })
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        document.getElementById('page-search')?.focus()
      }
      if (event.key === 'PageDown' || event.key === 'ArrowDown') {
        event.preventDefault()
        useApp.setState({ page: Math.min(useApp.getState().pageCount, useApp.getState().page + 1) })
      }
      if (event.key === 'PageUp' || event.key === 'ArrowUp') {
        event.preventDefault()
        useApp.setState({ page: Math.max(1, useApp.getState().page - 1) })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!booted) {
    return (
      <div className="shell">
        <div className="center-msg">
          <BookOpen />
          <strong>PageCut</strong>
        </div>
      </div>
    )
  }

  return (
    <div className="shell">
      <header className="titlebar">
        <div className="brand">
          <Logo />
          <div>
            <strong>PageCut</strong>
            <div>{session ? session.name : t('app.tagline')}</div>
          </div>
        </div>
        <div className="spacer" />
        <button className="icon-btn" title={t('action.shortcuts')} onClick={() => useApp.setState({ shortcutsOpen: true })}>
          ?
        </button>
        <button
          className="icon-btn"
          title={theme === 'dark' ? t('action.themeLight') : t('action.themeDark')}
          onClick={() => void toggleTheme()}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button className="icon-btn" title={t('action.settings')} onClick={() => useApp.setState({ settingsOpen: true })}>
          <Settings size={18} />
        </button>
      </header>
      {view === 'home' ? <HomeView /> : <WorkspaceView />}
      <Dialogs />
      <div className="toasts">
        {toasts.map((item) => (
          <button key={item.id} className={`toast ${item.tone === 'error' ? 'error' : ''}`} onClick={() => dismissToast(item.id)}>
            {item.text}
          </button>
        ))}
      </div>
    </div>
  )
}

async function toggleTheme(): Promise<void> {
  const next = useApp.getState().theme === 'dark' ? 'light' : 'dark'
  const result = await window.pagecut.updateSettings({ theme: next })
  if (!result.ok) return
  applyTheme(result.data.theme)
  useApp.setState({ settings: result.data.settings })
}

function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0f6e68" />
      <path d="M9 7h8l6 6v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z" fill="#fff" />
      <path d="M17 7v6h6" fill="#d7eeeb" />
      <path d="M8 19h16" stroke="#083f3c" strokeWidth="1.7" />
    </svg>
  )
}
