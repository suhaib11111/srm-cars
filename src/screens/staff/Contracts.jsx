// Contracts (manager and owner): the active contract, upload a new version, and every old version.
// Old versions are kept, and every signed contract remembers which version it used. No developer needed.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Download, Eye, FileText, Image as ImageIcon, MoreHorizontal, RefreshCw, Upload, X, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '../../components'
import { Field, Toggle } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { useLoad } from '../../state/App'
import { countPages, pageImage, pdfPages } from '../../lib/pdfView'
import d from './Desk.module.css'
import s from './ContractsAdmin.module.css'

const MAX_BYTES = 10 * 1024 * 1024
const TYPES = ['application/pdf', 'image/jpeg', 'image/png']
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2]

// "4 Dec 2026, 11:52 PM", Erbil time
const STAMP = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Baghdad' })
function stamp(date) {
  if (!date) return '—'
  const p = Object.fromEntries(STAMP.formatToParts(new Date(date)).map((x) => [x.type, x.value]))
  return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${(p.dayPeriod || '').toUpperCase()}`
}
const size = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const pagesText = (t, n) => (n === 1 ? t('1 page') : t('{n} pages', { n }))
const fileName = (v) => `SRM CARS contract v${v.version}.pdf`

/** One page of a version as a picture. Keeps the last picture while a sharper one is drawn (zoom). */
function usePage(v, n, width, tick = 0) {
  const key = v ? `${v.path}|${n}` : ''
  const [st, setSt] = useState({ key: '', src: null, error: null })
  useEffect(() => {
    if (!v) return undefined
    let on = true
    pageImage(v.path, () => api.contractFile(v.path), n, width)
      .then((src) => on && setSt({ key, src, error: null }), (error) => on && setSt({ key, src: null, error }))
    return () => { on = false }
  }, [key, width, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  return st.key === key ? st : { src: null, error: null }
}

/** Escape closes, Tab stays inside, focus goes back where it was */
function useDialog(box, onClose, first) {
  useEffect(() => {
    const before = document.activeElement
    const body = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ;(first?.current || box.current)?.focus()
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
      if (e.key !== 'Tab' || !box.current) return
      const all = [...box.current.querySelectorAll('button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])')]
      if (!all.length) return
      const a = all[0], z = all[all.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = body; before?.focus?.() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}

export default function Contracts() {
  const { t } = useI18n()
  const list = useLoad(() => api.contractTemplates(), [])
  const all = list.data || []
  const active = all.find((v) => v.active) || null
  const firstLoad = list.loading && !list.data
  const picker = useRef(null)
  const uploadCard = useRef(null)
  const [files, setFiles] = useState([]) // { id, file, pages }
  const [title, setTitle] = useState('Rental contract')
  const [makeActive, setMakeActive] = useState(true)
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [toast, setToast] = useState(null) // { text, bad }
  const [viewing, setViewing] = useState(null)
  const [asking, setAsking] = useState(null)
  const [askErr, setAskErr] = useState('')

  useEffect(() => {
    if (!toast) return undefined
    const id = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(id)
  }, [toast])

  function browse(activate) {
    if (activate) setMakeActive(true)
    uploadCard.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    picker.current?.click()
  }

  function add(chosen) {
    setErr('')
    const ok = []
    for (const f of chosen) {
      if (!TYPES.includes(f.type)) { setErr(t('Only PDF, JPG or PNG files.')); continue }
      if (f.size > MAX_BYTES) { setErr(t('{name} is bigger than 10 MB.', { name: f.name })); continue }
      ok.push({ id: `${f.name}-${f.size}-${f.lastModified}-${Math.random()}`, file: f, pages: f.type === 'application/pdf' ? null : 1 })
    }
    if (!ok.length) return
    setFiles((o) => [...o, ...ok])
    const set = (id, pages) => setFiles((o) => o.map((y) => (y.id === id ? { ...y, pages } : y)))
    ok.filter((x) => x.pages === null).forEach((x) => countPages(x.file).then((n) => set(x.id, n), () => set(x.id, 0)))
  }

  async function upload(e) {
    e.preventDefault()
    if (!files.length) return setErr(t('Choose a file first.'))
    setBusy('up'); setErr('')
    try {
      const { filesToPdf } = await import('../../lib/contractPdf')
      const { bytes, pages } = await filesToPdf(files.map((x) => x.file))
      const v = await api.addContractTemplate({ title: title.trim() || 'Rental contract', bytes, pages, makeActive })
      setFiles([])
      setToast({ text: makeActive ? t('Version {v} uploaded and active', { v: v.version }) : t('Version {v} uploaded', { v: v.version }) })
      list.reload()
    } catch (x) { setErr(t(x.message || 'Could not save. Try again.')) } finally { setBusy('') }
  }

  async function activate() {
    setBusy('a'); setAskErr('')
    try {
      await api.setActiveContract(asking.id)
      setToast({ text: t('Version {v} is active now', { v: asking.version }) })
      setAsking(null); list.reload()
    } catch (x) { setAskErr(t(x.message || 'Could not save. Try again.')) } finally { setBusy('') }
  }

  async function download(v) {
    try {
      const url = await api.contractLink(v.path, { download: fileName(v) })
      const a = document.createElement('a')
      a.href = url; a.download = fileName(v); a.rel = 'noopener'
      document.body.appendChild(a); a.click(); a.remove()
    } catch (x) { setToast({ text: t(x.message || 'Could not save. Try again.'), bad: true }) }
  }

  return (
    <div className={d.page}>
      <header className={s.head}>
        <div>
          <h1>{t('Contracts')}</h1>
          <p className={s.sub}>{t('The contract customers sign at hand-over. Upload a new version any time; old versions are kept.')}</p>
        </div>
        <Button size="md" variant="glass" className={s.cap} icon={<Upload />} onClick={() => browse(false)}>{t('Upload new version')}</Button>
      </header>

      <div className={s.grid}>
        <section className={s.card} aria-labelledby="c-active">
          <h2 id="c-active" className={s.eyebrow}>{t('Active contract')}</h2>
          {firstLoad ? <HeroSkeleton />
            : list.error && !list.data ? <Problem t={t} onRetry={list.reload} />
              : active ? <ActiveHero v={active} t={t} onPreview={() => setViewing(active)} onDownload={() => download(active)} onReplace={() => browse(true)} />
                : <EmptyHero t={t} onUpload={() => browse(true)} />}
        </section>

        <section ref={uploadCard} className={s.card} aria-labelledby="c-upload">
          <h2 id="c-upload" className={s.h2}>{t('Upload new version')}</h2>
          <form className={s.form} onSubmit={upload}>
            <label
              className={`${s.drop}${over ? ` ${s.over}` : ''}`}
              onDragOver={(e) => { e.preventDefault(); setOver(true) }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false) }}
              onDrop={(e) => { e.preventDefault(); setOver(false); add([...(e.dataTransfer?.files || [])]) }}
            >
              <input ref={picker} type="file" accept="application/pdf,image/jpeg,image/png" multiple onChange={(e) => { add([...(e.target.files || [])]); e.target.value = '' }} />
              <span className={s.dropIcon}><Upload aria-hidden="true" /></span>
              <span className={s.dropMain}>{t('Drop PDF or photos here')}</span>
              <span className={s.browse}>{t('or browse')}</span>
              <span className={s.hint}>{t('PDF, JPG, PNG · max 10 MB')}</span>
            </label>

            {files.length > 0 && (
              <ul className={s.files}>
                {files.map((x) => (
                  <li key={x.id} className={s.file}>
                    <span className={s.fileIcon}>{x.file.type === 'application/pdf' ? <FileText aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}</span>
                    <span className={s.fileText}>
                      <b>{x.file.name}</b>
                      <small>{size(x.file.size)}{x.pages ? ` · ${pagesText(t, x.pages)}` : ''}</small>
                    </span>
                    <button type="button" className={s.x} aria-label={t('Remove {name}', { name: x.file.name })} onClick={() => setFiles((o) => o.filter((y) => y.id !== x.id))}><X /></button>
                  </li>
                ))}
              </ul>
            )}
            {files.length > 1 && <p className={s.hint}>{t('The pages are put together in this order.')}</p>}

            <Field label={t('Name')} id="ctitle"><input id="ctitle" className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>

            <div className={s.switchRow}>
              <span>
                <b>{t('Use this version from now on')}</b>
                <small>{t('New hand-overs are signed with this version.')}</small>
              </span>
              <Toggle on={makeActive} onChange={setMakeActive} label={t('Use this version from now on')} />
            </div>

            {err && <p className={s.err} role="alert">{err}</p>}
            <Button type="submit" size="md" full className={s.cap} loading={busy === 'up'} disabled={!files.length || busy === 'up'}>{t('Upload')}</Button>
          </form>
        </section>
      </div>

      {(firstLoad || all.length > 0) && (
        <section className={`${s.card} ${s.history}`} aria-labelledby="c-history">
          <h2 id="c-history" className={s.h2}>{t('Version history')}{list.data && <span className={s.count}>{all.length}</span>}</h2>
          {firstLoad ? <RowsSkeleton /> : (
            <ul className={s.rows}>
              {all.map((v) => (
                <VersionRow key={v.id} v={v} t={t} onPreview={() => setViewing(v)} onActivate={() => { setAskErr(''); setAsking(v) }} onDownload={() => download(v)} />
              ))}
            </ul>
          )}
        </section>
      )}

      {viewing && <Preview v={viewing} t={t} onClose={() => setViewing(null)} onDownload={() => download(viewing)} />}
      {asking && <Confirm v={asking} t={t} busy={busy === 'a'} error={askErr} onCancel={() => setAsking(null)} onConfirm={activate} />}
      {createPortal(
        <div className={s.toastWrap} role="status" aria-live="polite">
          {toast && <div className={`${s.toast}${toast.bad ? ` ${s.toastBad}` : ''}`}>{toast.bad ? <AlertCircle aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}<span>{toast.text}</span></div>}
        </div>,
        document.body,
      )}
    </div>
  )
}

function ActiveHero({ v, t, onPreview, onDownload, onReplace }) {
  const [tick, setTick] = useState(0)
  const page = usePage(v, 1, 300, tick)
  return (
    <div className={s.hero}>
      <div className={s.sheet}>
        {page.src ? (
          <button type="button" className={s.sheetBtn} onClick={onPreview} aria-label={t('Preview')}><img src={page.src} alt="" /></button>
        ) : page.error ? (
          <div className={s.sheetMsg}>
            <span>{t('Could not show the preview.')}</span>
            <Button size="md" variant="glass" className={s.cap} onClick={() => setTick(tick + 1)}>{t('Try again')}</Button>
          </div>
        ) : <span className={`${s.skel} ${s.fill}`} />}
      </div>
      <div className={s.info}>
        <div>
          <h3 className={s.title}>{v.title}</h3>
          <div className={s.tags}><span className={s.ver}>v{v.version}</span><span className={`${s.badge} ${s.on}`}>{t('Active')}</span></div>
        </div>
        <dl className={s.facts}>
          <div><dt>{t('Pages')}</dt><dd>{v.pages || '—'}</dd></div>
          <div><dt>{t('Uploaded')}</dt><dd>{stamp(v.createdAt)}</dd></div>
          {v.uploadedBy && <div><dt>{t('Uploaded by')}</dt><dd>{v.uploadedBy}</dd></div>}
        </dl>
        <div className={s.actions}>
          <Button size="md" className={s.cap} icon={<Eye />} onClick={onPreview}>{t('Preview')}</Button>
          <Button size="md" variant="glass" className={s.cap} icon={<Download />} onClick={onDownload}>{t('Download')}</Button>
          <Button size="md" variant="glass" className={s.cap} icon={<RefreshCw />} onClick={onReplace}>{t('Replace')}</Button>
        </div>
      </div>
    </div>
  )
}

function EmptyHero({ t, onUpload }) {
  return (
    <div className={s.empty}>
      <svg className={s.art} viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="56" fill="currentColor" opacity=".06" />
        <rect x="36" y="24" width="46" height="62" rx="7" fill="var(--surface)" stroke="currentColor" strokeOpacity=".28" strokeWidth="2" />
        <path d="M46 40h26M46 49h26M46 58h16" stroke="currentColor" strokeOpacity=".28" strokeWidth="3" strokeLinecap="round" />
        <circle cx="80" cy="82" r="15" fill="var(--lime)" />
        <path d="M80 75v14M73 82h14" stroke="var(--on-accent)" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <h3>{t('No contract yet')}</h3>
      <p>{t('Upload the company’s contract. Until then only the filled-in last page is signed at hand-over.')}</p>
      <Button size="md" className={s.cap} icon={<Upload />} onClick={onUpload}>{t('Upload a contract')}</Button>
    </div>
  )
}

function Problem({ t, onRetry }) {
  return (
    <div className={s.empty} role="alert">
      <AlertCircle className={s.problemIcon} aria-hidden="true" />
      <h3>{t('Could not load the contracts.')}</h3>
      <p>{t('Check the internet connection and try again.')}</p>
      <Button size="md" variant="glass" className={s.cap} icon={<RefreshCw />} onClick={onRetry}>{t('Try again')}</Button>
    </div>
  )
}

function HeroSkeleton() {
  return (
    <div className={s.hero} aria-busy="true">
      <div className={s.sheet}><span className={`${s.skel} ${s.fill}`} /></div>
      <div className={s.info}>
        <span className={s.skel} style={{ height: 28, width: '70%' }} />
        <span className={s.skel} style={{ height: 20, width: '35%' }} />
        <span className={s.skel} style={{ height: 72 }} />
        <span className={s.skel} style={{ height: 46, width: '80%' }} />
      </div>
    </div>
  )
}

function RowsSkeleton() {
  return (
    <ul className={s.rows} aria-busy="true">
      {[0, 1].map((i) => (
        <li key={i} className={s.vrow}>
          <span className={`${s.thumb} ${s.skel}`} />
          <span className={s.vmain}><span className={s.skel} style={{ height: 16, width: '45%' }} /><span className={s.skel} style={{ height: 13, width: '70%', marginTop: 8 }} /></span>
        </li>
      ))}
    </ul>
  )
}

function VersionRow({ v, t, onPreview, onActivate, onDownload }) {
  const thumb = usePage(v, 1, 44)
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    const key = (e) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus() } }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    box.current?.querySelector('[role=menuitem]')?.focus()
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key) }
  }, [open])
  const pick = (fn) => () => { setOpen(false); fn() }
  return (
    <li className={s.vrow}>
      <button type="button" className={s.thumb} onClick={onPreview} aria-label={`${t('Preview')} v${v.version}`}>
        {thumb.src ? <img src={thumb.src} alt="" /> : <span className={`${s.skel} ${s.fill}`} />}
      </button>
      <span className={s.vmain}>
        <b>v{v.version} · {v.title}</b>
        <span className={s.vmeta}>
          <span>{stamp(v.createdAt)}</span>
          {v.uploadedBy && <span>{v.uploadedBy}</span>}
          {v.pages ? <span>{pagesText(t, v.pages)}</span> : null}
        </span>
      </span>
      <span className={`${s.badge} ${v.active ? s.on : s.old}`}>{v.active ? t('Active') : t('Old')}</span>
      <span className={s.menuBox} ref={box}>
        <button type="button" className={s.tool} aria-label={t('More actions')} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><MoreHorizontal /></button>
        {open && (
          <span className={s.menu} role="menu">
            <button type="button" role="menuitem" onClick={pick(onPreview)}><Eye aria-hidden="true" />{t('Preview')}</button>
            {!v.active && <button type="button" role="menuitem" onClick={pick(onActivate)}><CheckCircle2 aria-hidden="true" />{t('Make active')}</button>}
            <button type="button" role="menuitem" onClick={pick(onDownload)}><Download aria-hidden="true" />{t('Download')}</button>
          </span>
        )}
      </span>
    </li>
  )
}

function Thumb({ v, n, current, onPick, t }) {
  const pic = usePage(v, n, 96)
  return (
    <button type="button" aria-current={current} aria-label={t('Page {n}', { n })} onClick={onPick}>
      {pic.src ? <img src={pic.src} alt="" /> : <span className={`${s.skel} ${s.fill}`} />}
      <span>{n}</span>
    </button>
  )
}

function Preview({ v, t, onClose, onDownload }) {
  const box = useRef(null)
  const closeBtn = useRef(null)
  const [n, setN] = useState(1)
  const [total, setTotal] = useState(v.pages || 1)
  const [zi, setZi] = useState(2)
  const [tick, setTick] = useState(0)
  const narrow = window.innerWidth < 700
  const width = Math.round(Math.min(820, window.innerWidth - (narrow ? 24 : 220)) * ZOOMS[zi])
  const page = usePage(v, n, width, tick)
  useDialog(box, onClose, closeBtn)
  useEffect(() => { pdfPages(v.path, () => api.contractFile(v.path)).then(setTotal, () => {}) }, [v.path])
  const pages = Array.from({ length: total }, (_, i) => i + 1)

  return createPortal(
    <div className={s.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} tabIndex={-1} className={s.modal} role="dialog" aria-modal="true" aria-label={`v${v.version} · ${v.title}`}>
        <div className={s.mHead}>
          <span className={s.mTitle}>v{v.version} · {v.title}</span>
          <button type="button" className={s.tool} disabled={n <= 1} onClick={() => setN(n - 1)} aria-label={t('Previous page')}><ChevronLeft className={s.flip} /></button>
          <span className={s.num} aria-live="polite">{n} / {total}</span>
          <button type="button" className={s.tool} disabled={n >= total} onClick={() => setN(n + 1)} aria-label={t('Next page')}><ChevronRight className={s.flip} /></button>
          <span className={s.sep} />
          <button type="button" className={s.tool} disabled={zi === 0} onClick={() => setZi(zi - 1)} aria-label={t('Zoom out')}><ZoomOut /></button>
          <span className={`${s.num} ${s.hideSm}`}>{Math.round(ZOOMS[zi] * 100)}%</span>
          <button type="button" className={s.tool} disabled={zi === ZOOMS.length - 1} onClick={() => setZi(zi + 1)} aria-label={t('Zoom in')}><ZoomIn /></button>
          <button type="button" className={`${s.tool} ${s.hideSm}`} onClick={onDownload} aria-label={t('Download')}><Download /></button>
          <button ref={closeBtn} type="button" className={s.tool} onClick={onClose} aria-label={t('Close')}><X /></button>
        </div>
        <div className={s.mBody}>
          {total > 1 && (
            <div className={s.mThumbs}>
              {pages.map((i) => <Thumb key={i} v={v} n={i} t={t} current={i === n} onPick={() => setN(i)} />)}
            </div>
          )}
          <div className={s.mStage}>
            {page.src ? <img src={page.src} alt={t('Page {n}', { n })} style={{ width }} />
              : page.error ? (
                <div className={s.sheetMsg}>
                  <span>{t('Could not show the preview.')}</span>
                  <Button size="md" variant="glass" className={s.cap} onClick={() => setTick(tick + 1)}>{t('Try again')}</Button>
                </div>
              ) : <span className={`${s.skel} ${s.stageSkel}`} style={{ width: Math.min(width, 640) }} />}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function Confirm({ v, t, busy, error, onCancel, onConfirm }) {
  const box = useRef(null)
  const yes = useRef(null)
  useDialog(box, onCancel, yes)
  return createPortal(
    <div className={s.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel() }}>
      <div ref={box} tabIndex={-1} className={s.dialog} role="alertdialog" aria-modal="true" aria-labelledby="cf-h" aria-describedby="cf-p">
        <h3 id="cf-h">{t('Make version {v} active?', { v: v.version })}</h3>
        <p id="cf-p">{t('New hand-overs will use this version. Contracts already signed keep theirs.')}</p>
        {error && <p className={s.err} role="alert">{error}</p>}
        <div className={s.dialogBtns}>
          <Button size="md" variant="glass" className={s.cap} onClick={onCancel} disabled={busy}>{t('Cancel')}</Button>
          <Button ref={yes} size="md" className={s.cap} loading={busy} onClick={onConfirm}>{t('Make active')}</Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
