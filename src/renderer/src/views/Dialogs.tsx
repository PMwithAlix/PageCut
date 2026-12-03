import { useEffect, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { formatBytes } from '@shared/format'
import type { ExternalSite } from '@shared/constants'
import type { Settings } from '@shared/types'
import { translate } from '../i18n'
import { applyLanguage, applyTheme, toast, useApp } from '../store'
import { answerPassword } from '../pdf/passwords'
import { openSession, refreshLibrary } from '../pdf/actions'

export function Dialogs() {
  const settingsOpen = useApp((state) => state.settingsOpen)
  const aboutOpen = useApp((state) => state.aboutOpen)
  const shortcutsOpen = useApp((state) => state.shortcutsOpen)
  const ai = useApp((state) => state.ai)
  const password = useApp((state) => state.password)
  const exporting = useApp((state) => state.exporting)
  const progress = useApp((state) => state.progress)
  const language = useApp((state) => state.settings.language)
  const t = (key: string, vars?: Record<string, string | number>) => translate(language, key, vars)

  return (
    <>
      {settingsOpen ? <SettingsDialog /> : null}
      {aboutOpen ? (
        <Backdrop onClose={() => useApp.setState({ aboutOpen: false })}>
          <h2>{t('action.about')}</h2>
          <p>{t('about.body')}</p>
          <p className="muted">{t('about.version', { version: useApp.getState().version })}</p>
          <p className="note">{t('about.limits')}</p>
        </Backdrop>
      ) : null}
      {shortcutsOpen ? (
        <Backdrop onClose={() => useApp.setState({ shortcutsOpen: false })}>
          <h2>{t('shortcuts.title')}</h2>
          <Shortcut label={t('shortcut.open')} keys="Ctrl+O" />
          <Shortcut label={t('shortcut.close')} keys="Ctrl+W" />
          <Shortcut label={t('shortcut.find')} keys="Ctrl+F" />
          <Shortcut label={t('shortcut.export')} keys="Ctrl+Enter" />
          <Shortcut label={t('shortcut.pages')} keys="PageUp / PageDown" />
          <Shortcut label={t('shortcut.zoom')} keys="Ctrl++ / Ctrl+-" />
          <Shortcut label={t('shortcut.fit')} keys="Ctrl+0 / Ctrl+1" />
        </Backdrop>
      ) : null}
      {ai ? <AiDialog /> : null}
      {password ? <PasswordDialog wrong={password.wrong} /> : null}
      {exporting && progress ? (
        <div className="backdrop">
          <div className="dialog" role="alertdialog">
            <h2>{t('progress.title')}</h2>
            <p>{t(`progress.${progress?.phase || 'load'}`)}</p>
            <div className="progress">
              <span style={{ width: `${progress && progress.total ? Math.round((progress.completed / progress.total) * 100) : 8}%` }} />
            </div>
            <div className="actions">
              <button className="btn-ghost" onClick={() => void window.pagecut.cancelExport()}>{t('action.cancel')}</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

function SettingsDialog() {
  const settings = useApp((state) => state.settings)
  const t = (key: string) => translate(settings.language, key)
  const save = async (patch: Partial<Settings>) => {
    const result = await window.pagecut.updateSettings(patch)
    if (!result.ok) return
    applyTheme(result.data.theme)
    applyLanguage(result.data.settings.language)
    useApp.setState({ settings: result.data.settings })
  }
  return (
    <Backdrop onClose={() => useApp.setState({ settingsOpen: false })}>
      <h2>{t('settings.title')}</h2>
      <label className="field">
        {t('settings.language')}
        <select value={settings.language} onChange={(event) => void save({ language: event.target.value as Settings['language'] })}>
          <option value="fa">فارسی</option>
          <option value="en">English</option>
        </select>
      </label>
      <label className="field">
        {t('settings.theme')}
        <select value={settings.theme} onChange={(event) => void save({ theme: event.target.value as Settings['theme'] })}>
          <option value="light">{t('settings.theme.light')}</option>
          <option value="dark">{t('settings.theme.dark')}</option>
          <option value="system">{t('settings.theme.system')}</option>
        </select>
      </label>
      <label className="field">
        {t('settings.output')}
        <span>{settings.defaultOutputDir || t('settings.noFolder')}</span>
        <button
          className="btn-ghost"
          onClick={() => {
            void window.pagecut.chooseDir().then((result) => {
              if (result.ok) void refreshSettings()
            })
          }}
        >
          {t('settings.chooseFolder')}
        </button>
      </label>
      <label className="field">
        {t('settings.naming')}
        <select value={settings.naming} onChange={(event) => void save({ naming: event.target.value as Settings['naming'] })}>
          <option value="ranges">{t('settings.naming.ranges')}</option>
          <option value="count">{t('settings.naming.count')}</option>
        </select>
      </label>
      <label className="field">
        {t('settings.after')}
        <select value={settings.afterExport} onChange={(event) => void save({ afterExport: event.target.value as Settings['afterExport'] })}>
          <option value="ai-panel">{t('settings.after.ai')}</option>
          <option value="open-folder">{t('settings.after.folder')}</option>
          <option value="open-file">{t('settings.after.file')}</option>
          <option value="none">{t('settings.after.none')}</option>
        </select>
      </label>
      <label className="field">
        {t('settings.offset')}
        <input className="ltr" type="number" value={settings.defaultOffset} onChange={(event) => void save({ defaultOffset: Number(event.target.value) })} />
      </label>
      <label className="field">
        {t('settings.preview')}
        <select value={settings.previewQuality} onChange={(event) => void save({ previewQuality: event.target.value as Settings['previewQuality'] })}>
          <option value="standard">{t('settings.preview.standard')}</option>
          <option value="low">{t('settings.preview.low')}</option>
        </select>
      </label>
      <label className="field" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <input type="checkbox" checked={settings.showRecents} onChange={(event) => void save({ showRecents: event.target.checked })} />
        {t('settings.recents')}
      </label>
      <p className="note">{t('settings.clearExplain')}</p>
      <button
        className="btn-danger"
        onClick={() => {
          void window.pagecut.clearHistory().then((result) => {
            if (!result.ok) return
            useApp.setState({ history: [] })
            toast('ok', translate(useApp.getState().settings.language, 'settings.cleared'))
          })
        }}
      >
        {t('settings.clearHistory')}
      </button>
    </Backdrop>
  )
}

function AiDialog() {
  const ai = useApp((state) => state.ai)
  const language = useApp((state) => state.settings.language)
  const [filePath, setFilePath] = useState('')
  const t = (key: string, vars?: Record<string, string | number>) => translate(language, key, vars)
  useEffect(() => {
    if (!ai) return
    void window.pagecut.getPaths(ai.historyId).then((result) => {
      if (result.ok) setFilePath(result.data.outputPath)
    })
  }, [ai])
  if (!ai) return null
  return (
    <Backdrop onClose={() => useApp.setState({ ai: null })}>
      <div data-testid="ai-ready">
        <h2>{t('ai.title')}</h2>
        <p>{ai.fileName}</p>
        <p>{t('ai.pages', { count: ai.pageCount })} · {t('ai.size', { size: formatBytes(ai.bytes, language) })}</p>
        <p className="muted">{t('ai.path')}</p>
        <div className="path">{filePath}</div>
        <p className="note">{t('ai.note')}</p>
        <div className="actions">
          <button className="btn-ghost" onClick={() => void copyPath(filePath)}>{t('action.copy')}</button>
          <button className="btn-ghost" onClick={() => void window.pagecut.reveal(ai.historyId, 'folder')}>{t('action.openFolder')}</button>
          <button className="btn-ghost" onClick={() => void window.pagecut.reveal(ai.historyId, 'open')}>{t('action.openFile')}</button>
          <button className="btn-ghost" onClick={() => void openHistory(ai.historyId)}>{t('action.openHere')}</button>
        </div>
        <div className="actions">
          <button className="btn-primary" onClick={() => void window.pagecut.openExternal('chatgpt' satisfies ExternalSite)}>{t('ai.chatgpt')}</button>
          <button className="btn-primary" onClick={() => void window.pagecut.openExternal('gemini')}>{t('ai.gemini')}</button>
          <button className="btn-primary" onClick={() => void window.pagecut.openExternal('notebooklm')}>{t('ai.notebook')}</button>
        </div>
      </div>
    </Backdrop>
  )
}

function PasswordDialog({ wrong }: { wrong: boolean }) {
  const language = useApp((state) => state.settings.language)
  const [value, setValue] = useState('')
  const t = (key: string) => translate(language, key)
  return (
    <div className="backdrop">
      <form
        className="dialog"
        onSubmit={(event) => {
          event.preventDefault()
          answerPassword(value)
        }}
      >
        <h2>{t('viewer.passwordTitle')}</h2>
        {wrong ? <div className="banner warn">{t('viewer.passwordWrong')}</div> : null}
        <label className="field">
          {t('viewer.passwordLabel')}
          <input type="password" autoFocus value={value} onChange={(event) => setValue(event.target.value)} />
        </label>
        <div className="actions">
          <button type="button" className="btn-ghost" onClick={() => answerPassword(null)}>{t('action.cancel')}</button>
          <button className="btn-primary" type="submit">{t('viewer.passwordOk')}</button>
        </div>
      </form>
    </div>
  )
}

function Backdrop({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="backdrop" onMouseDown={onClose}>
      <div className="dialog" onMouseDown={(event) => event.stopPropagation()} role="dialog">
        <div className="dialog-head">
          <span />
          <button className="icon-btn" onClick={onClose}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Shortcut({ label, keys }: { label: string; keys: string }) {
  return (
    <div className="row" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between' }}>
      <span>{label}</span>
      <b className="ltr">{keys}</b>
    </div>
  )
}

async function refreshSettings(): Promise<void> {
  await refreshLibrary()
}

async function copyPath(filePath: string): Promise<void> {
  const result = await window.pagecut.copyText(filePath)
  if (result.ok) toast('ok', translate(useApp.getState().settings.language, 'toast.copied'))
}

async function openHistory(id: string): Promise<void> {
  const result = await window.pagecut.openOutput(id)
  if (!result.ok) return
  useApp.setState({ ai: null })
  await openSession(result.data)
}
