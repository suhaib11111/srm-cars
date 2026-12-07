// Contracts → Template & versions: the active contract, every version (kept for ever), and uploading a new one.
// A version is a PDF (or photos) or a Word file (.docx) with {blanks} that are filled in at each hand-over.
// Only one version is active. A signed contract always keeps the exact version it was signed on.
import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Download, Eye, FileText, FileType2, Image as ImageIcon, MoreHorizontal, PenLine, RefreshCw, Upload, X } from 'lucide-react'
import { Button } from '../../components'
import { Field } from '../../components/ui'
import api from '../../data/api'
import { useLoad } from '../../state/App'
import { countPages } from '../../lib/pdfView'
import { BLANKS, blankLabel, isKnownBlank, stamp } from '../../lib/contractBlanks'
import { downloadFile, Preview, useDialog, usePage } from './contractKit'
import { createPortal } from 'react-dom'
import s from './ContractsAdmin.module.css'

const MAX_BYTES = 10 * 1024 * 1024
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const isWord = (f) => f.type === DOCX || /\.docx$/i.test(f.name || '')
const OK_TYPE = (f) => ['application/pdf', 'image/jpeg', 'image/png'].includes(f.type) || isWord(f)
const size = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const pagesText = (t, n) => (n === 1 ? t('1 page') : t('{n} pages', { n }))
const pdfName = (v) => `SRM CARS contract v${v.version}.pdf`
const wordName = (v) => `SRM CARS contract v${v.version}.docx`

export default function ContractTemplates({ t, canEdit, toast, onChanged }) {
  const list = useLoad(() => api.contractTemplates(), [])
  const all = list.data || []
  const active = all.find((v) => v.active) || null
  const firstLoad = list.loading && !list.data
  const nextVersion = Math.max(0, ...all.map((v) => v.version)) + 1
  const picker = useRef(null)
  const uploadCard = useRef(null)
  const [files, setFiles] = useState([]) // { id, file, pages, word, blanks, error }
  const [title, setTitle] = useState('Rental contract')
  const [note, setNote] = useState('')
  const [makeActive, setMakeActive] = useState(true)
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [viewing, setViewing] = useState(null)
  const [asking, setAsking] = useState(null)
  const [askErr, setAskErr] = useState('')

  function browse() {
    uploadCard.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    picker.current?.click()
  }

  function add(chosen) {
    setErr('')
    const ok = []
    for (const f of chosen) {
      if (!OK_TYPE(f)) { setErr(t('Only PDF, Word (.docx), JPG or PNG files.')); continue }
      if (f.size > MAX_BYTES) { setErr(t('{name} is bigger than 10 MB.', { name: f.name })); continue }
      ok.push({ id: `${f.name}-${f.size}-${f.lastModified}-${Math.random()}`, file: f, word: isWord(f), pages: f.type.startsWith('image/') ? 1 : null, blanks: null, error: '' })
    }
    if (!ok.length) return
    const word = ok.find((x) => x.word)
    // a Word file is the whole contract on its own: it can't be joined with PDFs or photos
    const next = word ? [word] : [...files.filter((x) => !x.word), ...ok]
    if (word && (ok.length > 1 || files.length)) setErr(t('A Word file is uploaded on its own. The other files were left out.'))
    setFiles(next)
    const set = (id, patch) => setFiles((o) => o.map((y) => (y.id === id ? { ...y, ...patch } : y)))
    next.filter((x) => x.pages === null && !x.word).forEach((x) => countPages(x.file).then((n) => set(x.id, { pages: n }), () => set(x.id, { pages: 0 })))
    if (word) {
      ;(async () => {
        try {
          const w = await import('../../lib/wordContract')
          set(word.id, { blanks: w.readBlanks(new Uint8Array(await word.file.arrayBuffer())) })
        } catch (x) { set(word.id, { error: t(x.message), blanks: [] }) }
      })()
    }
  }

  async function upload(e) {
    e.preventDefault()
    if (!files.length) return setErr(t('Choose a file first.'))
    if (files.some((x) => x.error)) return setErr(files.find((x) => x.error).error)
    setBusy('up'); setErr('')
    try {
      const { filesToPdf, picturesToPdf } = await import('../../lib/contractPdf')
      const name = title.trim() || 'Rental contract'
      let made
      if (files[0].word) {
        const w = await import('../../lib/wordContract')
        const src = new Uint8Array(await files[0].file.arrayBuffer())
        const fields = w.readBlanks(src)
        made = { ...(await picturesToPdf(await w.wordPages(src), name)), word: src, fields } // the preview PDF shows the blanks
      } else made = await filesToPdf(files.map((x) => x.file))
      const v = await api.addContractTemplate({ title: name, note, bytes: made.bytes, pages: made.pages, makeActive, word: made.word || null, fields: made.fields || [] })
      setFiles([]); setNote(''); setMakeActive(true)
      toast(makeActive ? t('Version {v} uploaded and active', { v: v.version }) : t('Version {v} uploaded', { v: v.version }))
      list.reload(); onChanged?.()
    } catch (x) {
      const m = t(x.message || 'Could not save. Try again.')
      setErr(m); toast(m, true)
    } finally { setBusy('') }
  }

  async function activate() {
    setBusy('a'); setAskErr('')
    try {
      await api.setActiveContract(asking.id)
      toast(t('Version {v} is active now', { v: asking.version }))
      setAsking(null); list.reload(); onChanged?.()
    } catch (x) { setAskErr(t(x.message || 'Could not save. Try again.')) } finally { setBusy('') }
  }

  const dl = (v, word = false) => downloadFile(word ? v.sourcePath : v.path, word ? wordName(v) : pdfName(v)).catch((x) => toast(t(x.message || 'Could not save. Try again.'), true))
  const blanks = files[0]?.word ? files[0].blanks : null

  return (
    <div className={s.tabBody}>
      <div className={`${s.grid}${canEdit ? '' : ` ${s.gridOne}`}`}>
        <section className={s.card} aria-labelledby="c-active">
          <h2 id="c-active" className={s.eyebrow}>{t('Active template')}</h2>
          {firstLoad ? <HeroSkeleton />
            : list.error && !list.data ? <Problem t={t} onRetry={list.reload} />
              : active ? <ActiveHero v={active} t={t} canEdit={canEdit} onPreview={() => setViewing(active)} onDownload={() => dl(active)} onWord={() => dl(active, true)} onReplace={browse} />
                : <EmptyHero t={t} canEdit={canEdit} onUpload={browse} />}
          <p className={s.rule}>{t('Only one version is active. Contracts already signed always keep the exact version they were signed on.')}</p>
        </section>

        {canEdit && (
          <section ref={uploadCard} className={s.card} aria-labelledby="c-upload">
            <h2 id="c-upload" className={s.h2}>{t('Upload a new version')}</h2>
            <form className={s.form} onSubmit={upload}>
              <label
                className={`${s.drop}${over ? ` ${s.over}` : ''}`}
                onDragOver={(e) => { e.preventDefault(); setOver(true) }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false) }}
                onDrop={(e) => { e.preventDefault(); setOver(false); add([...(e.dataTransfer?.files || [])]) }}
              >
                <input ref={picker} type="file" accept={`application/pdf,image/jpeg,image/png,${DOCX},.docx`} multiple onChange={(e) => { add([...(e.target.files || [])]); e.target.value = '' }} />
                <span className={s.dropIcon}><Upload aria-hidden="true" /></span>
                <span className={s.dropMain}>{t('Drop the contract here')}</span>
                <span className={s.browse}>{t('or browse')}</span>
                <span className={s.hint}>{t('PDF or Word (.docx) · photos too · max 10 MB')}</span>
              </label>

              {files.length > 0 && (
                <ul className={s.files}>
                  {files.map((x) => (
                    <li key={x.id} className={s.file}>
                      <span className={s.fileIcon}>{x.word ? <FileType2 aria-hidden="true" /> : x.file.type === 'application/pdf' ? <FileText aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}</span>
                      <span className={s.fileText}>
                        <b>{x.file.name}</b>
                        <small>{size(x.file.size)}{x.word ? ' · Word' : x.pages ? ` · ${pagesText(t, x.pages)}` : ''}</small>
                      </span>
                      <button type="button" className={s.x} aria-label={t('Remove {name}', { name: x.file.name })} onClick={() => setFiles((o) => o.filter((y) => y.id !== x.id))}><X /></button>
                    </li>
                  ))}
                </ul>
              )}
              {files.length > 1 && <p className={s.hint}>{t('The pages are put together in this order.')}</p>}
              {files[0]?.error && <p className={s.err} role="alert">{files[0].error}</p>}
              {blanks && !files[0].error && <BlanksFound tags={blanks} t={t} />}

              <Field label={t('Version name')} id="ctitle"><input id="ctitle" className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
              <Field label={t('What changed?')} id="cnote">
                <textarea id="cnote" className="input" rows={3} value={note} maxLength={500} placeholder={t('For example: new deposit rules on page 2')} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <label className={s.checkRow}>
                <input type="checkbox" checked={makeActive} onChange={(e) => setMakeActive(e.target.checked)} />
                <span><b>{t('Make active for new hand-overs')}</b><small>{t('Contracts signed from now on use this version.')}</small></span>
              </label>

              {err && <p className={s.err} role="alert">{err}</p>}
              <Button type="submit" size="md" full className={s.cap} icon={<Upload />} loading={busy === 'up'} disabled={!files.length || busy === 'up' || (files[0]?.word && !blanks)}>
                {t('Upload version {n}', { n: nextVersion })}
              </Button>
              <WordHelp t={t} />
            </form>
          </section>
        )}
      </div>

      {(firstLoad || all.length > 0) && (
        <section className={`${s.card} ${s.history}`} aria-labelledby="c-history">
          <h2 id="c-history" className={s.h2}>{t('Version history')}{list.data && <span className={s.count}>{all.length}</span>}</h2>
          {firstLoad ? <RowsSkeleton /> : (
            <ul className={s.rows}>
              {all.map((v) => (
                <VersionRow key={v.id} v={v} t={t} canEdit={canEdit} onPreview={() => setViewing(v)}
                  onActivate={() => { setAskErr(''); setAsking(v) }} onDownload={() => dl(v)} onWord={() => dl(v, true)} />
              ))}
            </ul>
          )}
        </section>
      )}

      {viewing && <Preview path={viewing.path} pages={viewing.pages} title={`v${viewing.version} · ${viewing.title}`} t={t} onClose={() => setViewing(null)} onDownload={() => dl(viewing)} />}
      {asking && <Confirm v={asking} t={t} busy={busy === 'a'} error={askErr} onCancel={() => setAsking(null)} onConfirm={activate} />}
    </div>
  )
}

/** After choosing a Word file: which blanks the app fills, and which the staff type at hand-over */
function BlanksFound({ tags, t }) {
  if (!tags.length) return <p className={s.note}><AlertCircle aria-hidden="true" />{t('No {blanks} found in this Word file. It will be signed exactly as it is.')}</p>
  const auto = tags.filter(isKnownBlank), typed = tags.filter((x) => !isKnownBlank(x))
  return (
    <div className={s.blanksBox}>
      <p><CheckCircle2 aria-hidden="true" className={s.okIcon} />{t('{n} blanks are filled in by the app', { n: auto.length })}</p>
      {auto.length > 0 && <ul className={s.blankTags}>{auto.map((x) => <li key={x}>{`{${x.trim()}}`}</li>)}</ul>}
      {typed.length > 0 && <>
        <p><PenLine aria-hidden="true" />{t('{n} blanks are typed by the staff at hand-over', { n: typed.length })}</p>
        <ul className={`${s.blankTags} ${s.blankTagsTyped}`}>{typed.map((x) => <li key={x}>{`{${x.trim()}}`} · {t(blankLabel(x))}</li>)}</ul>
      </>}
    </div>
  )
}

/** The blanks the app knows, to type in the Word file */
function WordHelp({ t }) {
  const [copied, setCopied] = useState('')
  const copy = (k) => { navigator.clipboard?.writeText(`{${k}}`).then(() => { setCopied(k); setTimeout(() => setCopied(''), 1500) }, () => {}) }
  return (
    <details className={s.help}>
      <summary>{t('Blanks you can use in Word')}</summary>
      <p>{t('Type a blank in the Word file with curly brackets, like {customer_name}. Any other name, like {national_id}, is typed by the staff when the customer signs.')}</p>
      <ul>
        {BLANKS.map((b) => (
          <li key={b.key}>
            <button type="button" onClick={() => copy(b.key)} aria-label={t('Copy {blank}', { blank: `{${b.key}}` })}>
              <code>{`{${b.key}}`}</code>{copied === b.key && <em>{t('Copied')}</em>}
            </button>
            <span>{t(b.label)}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}

function ActiveHero({ v, t, canEdit, onPreview, onDownload, onWord, onReplace }) {
  const [tick, setTick] = useState(0)
  const page = usePage(v.path, 1, 300, tick)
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
          <div className={s.heroTags}><span className={s.ver}>v{v.version}</span><span className={`${s.badge} ${s.on}`}>{t('Active')}</span>{v.word && <span className={s.word}>Word</span>}</div>
        </div>
        <dl className={s.facts}>
          <div><dt>{t('Used since')}</dt><dd>{stamp(v.activatedAt || v.createdAt)}</dd></div>
          <div><dt>{t('Pages')}</dt><dd>{v.pages || '—'}</dd></div>
          {v.uploadedBy && <div><dt>{t('Uploaded by')}</dt><dd>{v.uploadedBy}</dd></div>}
          <div><dt>{t('Signed with it')}</dt><dd>{v.signed || 0}</dd></div>
          {v.word && <div><dt>{t('Blanks')}</dt><dd>{v.fields.length}</dd></div>}
        </dl>
        {v.note && <p className={s.changed}><b>{t('What changed?')}</b> {v.note}</p>}
        <div className={s.actions}>
          <Button size="md" className={s.cap} icon={<Eye />} onClick={onPreview}>{t('Preview')}</Button>
          <Button size="md" variant="glass" className={s.cap} icon={<Download />} onClick={onDownload}>{t('Download')}</Button>
          {v.word && <Button size="md" variant="glass" className={s.cap} icon={<FileType2 />} onClick={onWord}>{t('Word file')}</Button>}
          {canEdit && <Button size="md" variant="glass" className={s.cap} icon={<RefreshCw />} onClick={onReplace}>{t('Replace')}</Button>}
        </div>
      </div>
    </div>
  )
}

function EmptyHero({ t, canEdit, onUpload }) {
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
      {canEdit && <Button size="md" className={s.cap} icon={<Upload />} onClick={onUpload}>{t('Upload a contract')}</Button>}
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

function VersionRow({ v, t, canEdit, onPreview, onActivate, onDownload, onWord }) {
  const thumb = usePage(v.path, 1, 44)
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
        <span className={s.vtitle}><span className={s.ver}>v{v.version}</span><b>{v.title}</b>{v.word && <span className={s.word}>Word</span>}</span>
        <span className={s.vmeta}>
          <span>{stamp(v.createdAt)}</span>
          {v.uploadedBy && <span>{v.uploadedBy}</span>}
          {v.pages ? <span>{pagesText(t, v.pages)}</span> : null}
          <span>{v.signed === 1 ? t('1 contract signed') : t('{n} contracts signed', { n: v.signed || 0 })}</span>
        </span>
        {v.note && <span className={s.vnote}>{v.note}</span>}
      </span>
      <span className={`${s.badge} ${v.active ? s.on : s.old}`}>{v.active ? t('Active') : t('Retired')}</span>
      <Button size="md" variant="glass" className={`${s.cap} ${s.previewBtn}`} icon={<Eye />} onClick={onPreview}>{t('Preview')}</Button>
      <span className={s.menuBox} ref={box}>
        <button type="button" className={s.tool} aria-label={t('More actions')} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><MoreHorizontal /></button>
        {open && (
          <span className={s.menu} role="menu">
            <button type="button" role="menuitem" className={s.menuPreview} onClick={pick(onPreview)}><Eye aria-hidden="true" />{t('Preview')}</button>
            {canEdit && !v.active && <button type="button" role="menuitem" onClick={pick(onActivate)}><CheckCircle2 aria-hidden="true" />{t('Make active')}</button>}
            <button type="button" role="menuitem" onClick={pick(onDownload)}><Download aria-hidden="true" />{t('Download PDF')}</button>
            {v.word && <button type="button" role="menuitem" onClick={pick(onWord)}><FileType2 aria-hidden="true" />{t('Download Word file')}</button>}
          </span>
        )}
      </span>
    </li>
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
