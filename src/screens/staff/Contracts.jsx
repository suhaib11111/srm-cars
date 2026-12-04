// Contracts (manager and owner): upload the company's contract as a PDF or photos, choose the active version.
// Old versions are kept, and every signed contract remembers which version it used. No developer needed.
import { useState } from 'react'
import { Check, Eye, FileUp } from 'lucide-react'
import { Button, Chip } from '../../components'
import { Empty, ErrorNote, Field, Loading } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { useLoad } from '../../state/App'
import d from './Desk.module.css'
import s from './Contracts.module.css'

export default function Contracts() {
  const { t, day } = useI18n()
  const list = useLoad(() => api.contractTemplates(), [])
  const [title, setTitle] = useState('Rental contract')
  const [files, setFiles] = useState([])
  const [makeActive, setMakeActive] = useState(true)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  async function upload(e) {
    e.preventDefault()
    if (!files.length) return setErr(t('Choose a file first.'))
    setBusy('up'); setErr(''); setMsg('')
    try {
      const { filesToPdf } = await import('../../lib/contractPdf')
      const { bytes, pages } = await filesToPdf(files)
      const v = await api.addContractTemplate({ title: title.trim() || 'Rental contract', bytes, pages, makeActive })
      setFiles([]); setMsg(makeActive ? t('Version {v} is uploaded and used from now on.', { v: v.version }) : t('Version {v} is uploaded.', { v: v.version }))
      list.reload()
    } catch (x) { setErr(t(x.message || 'Could not save. Try again.')) } finally { setBusy('') }
  }
  async function activate(v) {
    setBusy('a' + v.id); setErr(''); setMsg('')
    try { await api.setActiveContract(v.id); list.reload() } catch (x) { setErr(t(x.message)) } finally { setBusy('') }
  }
  async function view(v) {
    const w = window.open('', '_blank')
    try { const url = await api.contractLink(v.path); if (w) w.location.href = url } catch (x) { w?.close(); setErr(t(x.message)) }
  }

  const all = list.data || []
  return (
    <div className={d.page}>
      <header className={d.top}>
        <div>
          <h1>{t('Contracts')}</h1>
          <p className={d.when}>{t('The contract customers sign at hand-over. Upload a new version any time; old versions are kept.')}</p>
        </div>
      </header>

      <form className={`${d.card} ${s.upload}`} onSubmit={upload}>
        <h2 className={d.h2}>{t('Upload a contract')}</h2>
        <Field label={t('Name')} id="ctitle"><input id="ctitle" className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <label className={s.fileBtn}>
          <FileUp aria-hidden="true" />{files.length ? t('Choose other files') : t('Choose a PDF or photos')}
          <input type="file" accept="application/pdf,image/*" multiple onChange={(e) => { setFiles([...(e.target.files || [])]); setErr(''); setMsg('') }} />
        </label>
        {files.length > 0 && (
          <div className={s.files}>
            {files.map((f, i) => <span key={i}>{i + 1}. {f.name}</span>)}
            {files.length > 1 && <span className={s.faint}>{t('The pages are put together in this order.')}</span>}
          </div>
        )}
        <button type="button" className={`choice${makeActive ? ' on' : ''}`} aria-pressed={makeActive} onClick={() => setMakeActive(!makeActive)}>
          <span className="grow"><b>{t('Use this version from now on')}</b></span>
          <span className={`check${makeActive ? ' on' : ''}`}><Check /></span>
        </button>
        {err && <p className={s.err} role="alert">{err}</p>}
        {msg && <p className="small lime-text" role="status">{msg}</p>}
        <Button type="submit" loading={busy === 'up'} disabled={!files.length}>{t('Upload')}</Button>
      </form>

      <section className={d.card} aria-labelledby="vers">
        <h2 id="vers" className={d.h2}>{t('Versions')} <small>{all.length}</small></h2>
        <ErrorNote error={list.error} onRetry={list.reload} />
        {list.loading && !list.data ? <Loading rows={2} height={60} /> : all.length ? (
          <div className={s.versions}>
            {all.map((v) => (
              <div key={v.id} className={s.version}>
                <span>
                  <b>v{v.version} · {v.title}</b>
                  <small>{t('Uploaded {day}', { day: day(v.createdAt) })}{v.pages ? ' · ' + t('{n} pages', { n: v.pages }) : ''}</small>
                </span>
                {v.active ? <Chip tone="lime" selected>{t('Active')}</Chip>
                  : <Button size="md" variant="glass" loading={busy === 'a' + v.id} onClick={() => activate(v)}>{t('Make active')}</Button>}
                <Button size="md" variant="glass" icon={<Eye />} onClick={() => view(v)}>{t('View')}</Button>
              </div>
            ))}
          </div>
        ) : <Empty title={t('No contract yet')} text={t('Upload the company’s contract. Until then only the filled-in last page is signed at hand-over.')} />}
      </section>
    </div>
  )
}
