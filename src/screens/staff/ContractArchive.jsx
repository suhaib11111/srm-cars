// Contracts → Signed contracts: every customer contract (newest first, 25 a page), with search and filters,
// and the selected one on the right: its PDF, file name, details, what happened when, and Void (manager or owner).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { AlertCircle, ChevronLeft, ChevronRight, Download, Eye, FileSignature, Plus, Printer, RefreshCw, Search, X } from 'lucide-react'
import { Button } from '../../components'
import api from '../../data/api'
import { useLoad } from '../../state/App'
import { autoFileName, cleanFileName, clockOnly, dayOnly, stamp } from '../../lib/contractBlanks'
import { ContractStatus, downloadFile, Preview, printFile, useDialog, usePage } from './contractKit'
import s from './ContractsAdmin.module.css'

export const PAGE_SIZE = 25
const CHIPS = [
  ['all', 'All'], ['signed', 'Signed'], ['awaiting_signature', 'Awaiting signature'], ['closed', 'Closed'], ['voided', 'Voided'],
]
export const shownName = (c) => c.fileName || autoFileName({ no: c.no, customerName: c.customerName, carName: c.carName, pickupAt: c.pickupAt })

/** Which paper the contract is on: "Template v3", a scanned paper contract, or only the filled-in last page */
function templateText(c, t) {
  if (c.templateVersion) return t('Template v{v}', { v: c.templateVersion })
  if (!c.signedAt) return t('Not signed yet')
  return c.kind === 'scan' ? t('Paper contract (scan)') : t('Last page only')
}

/**
 * f / setF: the filters as typed (the page keeps them, Export list uses them too). query: the filters for the database.
 * canManage: manager or owner (void, rename closed ones). toast(text, bad). onChanged(): the numbers at the top changed.
 */
export default function ContractArchive({ t, f, setF, query, canManage, toast, onChanged, onNew, tick }) {
  const [page, setPage] = useState(0)
  const [selId, setSelId] = useState(null)
  const [mine, setMine] = useState({}) // contracts changed here (renamed, voided) until the list loads again
  const key = JSON.stringify(query)
  useEffect(() => { setPage(0) }, [key])
  const list = useLoad(() => api.contractsList({ ...query, page, size: PAGE_SIZE }), [key, page, tick])
  const counts = useLoad(() => api.contractCounts(query), [key, tick])
  const cars = useLoad(() => api.adminCars(), [])
  useEffect(() => { setMine({}) }, [list.data])
  const rows = (list.data?.rows || []).map((c) => mine[c.id] || c)
  const total = list.data?.total || 0
  const sel = rows.find((c) => c.id === selId) || rows[0] || null
  const firstLoad = list.loading && !list.data
  const panel = useRef(null)
  const table = useRef(null)
  const filtered = f.status !== 'all' || f.range !== 'all' || f.carId || f.q.trim()

  useEffect(() => { if (list.error) toast(t('Could not load the contracts.'), true) }, [list.error]) // eslint-disable-line react-hooks/exhaustive-deps

  function pick(c, scroll) {
    setSelId(c.id)
    // phones: the details are under the table
    if (scroll && panel.current && window.matchMedia('(max-width: 1479px)').matches) setTimeout(() => panel.current.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
  }
  function rowKey(e, c, i) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(c, true) }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const next = rows[i + (e.key === 'ArrowDown' ? 1 : -1)]
      if (next) { setSelId(next.id); table.current?.querySelector(`[data-id="${next.id}"]`)?.focus() }
    }
  }
  const saved = (c) => { setMine((o) => ({ ...o, [c.id]: c })); onChanged?.() }
  const set = (patch) => setF((o) => ({ ...o, ...patch }))
  const n = (k) => (counts.data ? counts.data[k] ?? 0 : null)
  const carList = (cars.data || []).filter((c) => !c.removed || String(c.id) === String(f.carId))

  return (
    <div className={s.tabBody}>
      <div className={s.filters}>
        <div className={s.fRow}>
          <div className={`${s.fField} ${s.fSearch}`}>
            <label htmlFor="c-q">{t('Search')}</label>
            <span className={s.searchBox}>
              <Search aria-hidden="true" />
              <input id="c-q" className="input" type="search" value={f.q} autoComplete="off" placeholder={t('Contract no., customer, ID, car or plate')} onChange={(e) => set({ q: e.target.value })} />
              {f.q && <button type="button" className={s.clearQ} onClick={() => set({ q: '' })} aria-label={t('Clear search')}><X /></button>}
            </span>
          </div>
          <div className={s.fField}>
            <label htmlFor="c-range">{t('Date')}</label>
            <select id="c-range" className="input" value={f.range} onChange={(e) => set({ range: e.target.value })}>
              <option value="all">{t('All time')}</option>
              <option value="week">{t('This week')}</option>
              <option value="30d">{t('Last 30 days')}</option>
              <option value="year">{t('This year')}</option>
              <option value="custom">{t('Custom')}</option>
            </select>
          </div>
          {f.range === 'custom' && <>
            <div className={s.fField}>
              <label htmlFor="c-from">{t('From')}</label>
              <input id="c-from" className="input" type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} />
            </div>
            <div className={s.fField}>
              <label htmlFor="c-to">{t('To')}</label>
              <input id="c-to" className="input" type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} />
            </div>
          </>}
          <div className={s.fField}>
            <label htmlFor="c-car">{t('Car')}</label>
            <select id="c-car" className="input" value={f.carId} onChange={(e) => set({ carId: e.target.value })}>
              <option value="">{t('All cars')}</option>
              {carList.map((c) => <option key={c.id} value={c.id}>{c.name}{c.plate ? ` · ${c.plate}` : ''}</option>)}
            </select>
          </div>
        </div>
        <div className={s.chips} role="group" aria-label={t('Status')}>
          {CHIPS.map(([k, label]) => (
            <button key={k} type="button" className={`${s.chip}${f.status === k ? ` ${s.chipOn}` : ''}`} aria-pressed={f.status === k} onClick={() => set({ status: k })}>
              {k !== 'all' && <span className={`${s.dot} ${s[`st_${k}`]}`} aria-hidden="true" />}
              {t(label)}
              <span className={s.chipNum}>{n(k) ?? '·'}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={s.split}>
        <section className={`${s.card} ${s.tableCard}`} aria-label={t('Contracts')} aria-busy={list.loading}>
          {list.error && !list.data ? (
            <div className={s.empty} role="alert">
              <AlertCircle className={s.problemIcon} aria-hidden="true" />
              <h3>{t('Could not load the contracts.')}</h3>
              <p>{t('Check the internet connection and try again.')}</p>
              <Button size="md" variant="glass" className={s.cap} icon={<RefreshCw />} onClick={list.reload}>{t('Try again')}</Button>
            </div>
          ) : !firstLoad && !rows.length ? (
            <Nothing t={t} f={f} filtered={filtered} onClear={() => setF((o) => ({ ...o, q: '', status: 'all', range: 'all', carId: '', from: '', to: '' }))} onNew={onNew} />
          ) : (
            <>
              <div className={`${s.scroll}${list.loading && list.data ? ` ${s.dim}` : ''}`}>
                <table ref={table} className={s.table}>
                  <thead>
                    <tr>
                      <th scope="col">{t('Contract')}</th>
                      <th scope="col">{t('Customer')}</th>
                      <th scope="col">{t('Car')}</th>
                      <th scope="col">{t('Rental period')}</th>
                      <th scope="col">{t('Signed')}</th>
                      <th scope="col">{t('Status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {firstLoad ? <SkeletonRows /> : rows.map((c, i) => (
                      <tr key={c.id} data-id={c.id} tabIndex={0} aria-selected={sel?.id === c.id} className={sel?.id === c.id ? s.rowOn : ''}
                        onClick={() => pick(c, true)} onKeyDown={(e) => rowKey(e, c, i)} aria-label={`${c.no} · ${c.customerName}`}>
                        <td><b className={s.no}>{c.no}</b><small>{templateText(c, t)}</small></td>
                        <td><b>{c.customerName || '—'}</b><small>{c.customerNo || c.customerPhone || t('Walk-in')}</small></td>
                        <td><b>{c.carName || '—'}</b><small><span className={s.plate}>{c.plate || '—'}</span></small></td>
                        <td className={s.period}><span>{stamp(c.pickupAt)}</span><small>→ {stamp(c.returnAt)}</small></td>
                        <td>{c.signedAt ? <><span>{dayOnly(c.signedAt)}</span><small>{clockOnly(c.signedAt)}</small></> : <span className={s.faint}>—</span>}</td>
                        <td><ContractStatus status={c.status} t={t} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {total > 0 && (
                <nav className={s.pager} aria-label={t('Pages')}>
                  <span aria-live="polite">{t('{a}–{b} of {n}', { a: page * PAGE_SIZE + 1, b: Math.min(total, (page + 1) * PAGE_SIZE), n: total })}</span>
                  <span className={s.pagerBtns}>
                    <button type="button" className={s.tool} disabled={page === 0 || list.loading} onClick={() => setPage(page - 1)} aria-label={t('Previous page')}><ChevronLeft className={s.flip} /></button>
                    <button type="button" className={s.tool} disabled={(page + 1) * PAGE_SIZE >= total || list.loading} onClick={() => setPage(page + 1)} aria-label={t('Next page')}><ChevronRight className={s.flip} /></button>
                  </span>
                </nav>
              )}
            </>
          )}
        </section>

        <aside ref={panel} className={`${s.card} ${s.panel}`} aria-label={t('Contract details')}>
          {firstLoad ? <PanelSkeleton /> : sel ? (
            <ContractPanel key={sel.id} c={sel} t={t} canManage={canManage} toast={toast} onSaved={saved} />
          ) : (
            <div className={s.panelEmpty}><FileSignature aria-hidden="true" /><p>{t('Choose a contract to see it here.')}</p></div>
          )}
        </aside>
      </div>
    </div>
  )
}

function Nothing({ t, f, filtered, onClear, onNew }) {
  return (
    <div className={s.empty}>
      <Search className={s.emptyIcon} aria-hidden="true" />
      {f.q.trim() ? <>
        <h3>{t('No contracts match “{q}”.', { q: f.q.trim() })}</h3>
        <p>{t('Try a customer name, plate or contract number.')}</p>
      </> : filtered ? <>
        <h3>{t('No contracts match these filters.')}</h3>
        <p>{t('Try another date, car or status.')}</p>
      </> : <>
        <h3>{t('No contracts yet')}</h3>
        <p>{t('A contract is made for every rental and signed by the customer at hand-over.')}</p>
      </>}
      {filtered ? <Button size="md" variant="glass" className={s.cap} icon={<X />} onClick={onClear}>{t('Clear filters')}</Button>
        : <Button size="md" className={s.cap} icon={<Plus />} onClick={onNew}>{t('New contract for hand-over')}</Button>}
    </div>
  )
}

function SkeletonRows() {
  return Array.from({ length: 6 }, (_, i) => (
    <tr key={i} className={s.skelRow} aria-hidden="true">
      {[70, 80, 70, 90, 60, 50].map((w, j) => <td key={j}><span className={s.skel} style={{ height: 14, width: `${w}%` }} /><span className={s.skel} style={{ height: 11, width: `${w - 25}%`, marginTop: 8 }} /></td>)}
    </tr>
  ))
}

function PanelSkeleton() {
  return (
    <div className={s.pBody} aria-busy="true">
      <span className={s.skel} style={{ height: 26, width: '60%' }} />
      <span className={s.skel} style={{ height: 46 }} />
      <div className={s.pTop}><span className={`${s.pThumb} ${s.skel}`} /><span className={s.pFacts}>{[0, 1, 2, 3, 4].map((i) => <span key={i} className={s.skel} style={{ height: 14, marginBottom: 10 }} />)}</span></div>
      <span className={s.skel} style={{ height: 46 }} />
    </div>
  )
}

const EVENT = {
  created: 'Contract created',
  id_verified: 'ID and licence verified',
  signed: 'Signed by the customer on the tablet',
  returned: 'Car returned',
  closed: 'Contract closed',
  voided: 'Contract voided',
}

/** The selected contract: file name, PDF, details, timeline, Void */
function ContractPanel({ c, t, canManage, toast, onSaved }) {
  const auto = shownName(c)
  const [name, setName] = useState(auto)
  const [savingName, setSavingName] = useState(false)
  const [viewing, setViewing] = useState(false)
  const [voiding, setVoiding] = useState(false)
  const [busy, setBusy] = useState('')
  const undo = useRef(false) // Escape: put the name back, don't save
  const thumb = usePage(c.path, 1, 200)
  const events = useLoad(() => api.contractEvents(c.id), [c.id, c.status])
  const locked = ['closed', 'voided'].includes(c.status) && !canManage
  useEffect(() => { setName(auto) }, [auto])

  async function saveName() {
    if (undo.current) { undo.current = false; return setName(auto) }
    const v = cleanFileName(name)
    if (!v) { setName(auto); return toast(t('Type a file name.'), true) }
    setName(v)
    if (v === auto) return
    setSavingName(true)
    try { onSaved(await api.renameContract(c.id, v)); toast(t('File name saved')) } catch (x) { setName(auto); toast(t(x.message || 'Could not save. Try again.'), true) } finally { setSavingName(false) }
  }
  const run = (k, fn) => async () => { setBusy(k); try { await fn() } catch (x) { toast(t(x.message || 'Could not open the file. Try again.'), true) } finally { setBusy('') } }
  const signLink = c.bookingStatus === 'confirmed' ? `/staff/handover/${c.bookingId}` : `/staff/rental/${c.bookingId}`
  const evs = events.data || []

  return (
    <div className={s.pBody}>
      <div className={s.pMain}>
      <div className={s.pHead}>
        <h2>{c.no}</h2>
        <ContractStatus status={c.status} t={t} />
      </div>

      <div className={s.fileField}>
        <label htmlFor={`fn-${c.id}`}>{t('PDF file name')}</label>
        <input id={`fn-${c.id}`} className="input" value={name} dir="ltr" spellCheck={false} disabled={locked || savingName} aria-describedby={`fn-h-${c.id}`}
          onChange={(e) => setName(e.target.value)} onBlur={saveName}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } if (e.key === 'Escape') { e.stopPropagation(); undo.current = true; e.currentTarget.blur() } }} />
        <small id={`fn-h-${c.id}`}>{locked ? t('Only the manager or the owner can rename a closed contract.') : t('Letters, numbers, - _ and . only. Used when downloading.')}</small>
      </div>

      <div className={s.pTop}>
        {c.path ? (
          <button type="button" className={s.pThumb} onClick={() => setViewing(true)} aria-label={t('Preview')}>
            {thumb.src ? <img src={thumb.src} alt="" /> : thumb.error ? <span className={s.thumbErr}><FileSignature aria-hidden="true" /></span> : <span className={`${s.skel} ${s.fill}`} />}
          </button>
        ) : <span className={`${s.pThumb} ${s.pThumbNone}`}><FileSignature aria-hidden="true" /><small>{t('Not signed yet')}</small></span>}
        <dl className={s.pFacts}>
          <div><dt>{t('Customer')}</dt><dd>{c.customerName || '—'}{c.customerNo && <small> · {c.customerNo}</small>}</dd></div>
          <div><dt>{t('Car')}</dt><dd>{c.carName || '—'}</dd></div>
          <div><dt>{t('Plate')}</dt><dd><span className={s.plate}>{c.plate || '—'}</span></dd></div>
          <div><dt>{t('Pick-up')}</dt><dd>{stamp(c.pickupAt)}</dd></div>
          <div><dt>{t('Return')}</dt><dd>{stamp(c.returnAt)}</dd></div>
          <div><dt>{t('Handled by')}</dt><dd>{c.staffName || '—'}</dd></div>
          <div><dt>{t('Template')}</dt><dd>{templateText(c, t)}</dd></div>
        </dl>
      </div>

      {c.path ? (
        <div className={s.pBtns}>
          <Button size="md" className={s.cap} icon={<Eye />} onClick={() => setViewing(true)}>{t('Preview')}</Button>
          <Button size="md" variant="glass" className={s.cap} icon={<Download />} loading={busy === 'dl'} onClick={run('dl', () => downloadFile(c.path, name || auto))}>{t('Download')}</Button>
          <Button size="md" variant="glass" className={s.cap} icon={<Printer />} loading={busy === 'pr'} onClick={run('pr', () => printFile(c.path))}>{t('Print')}</Button>
        </div>
      ) : c.status === 'awaiting_signature' && c.bookingId ? (
        <div className={s.pBtns}>
          <Link to={signLink} className={s.signNow}><FileSignature aria-hidden="true" />{t('Sign now')}</Link>
        </div>
      ) : null}
      </div>

      <div className={s.pSide}>
      <section aria-labelledby={`tl-${c.id}`}>
        <h3 id={`tl-${c.id}`} className={s.pH3}>{t('Activity')}</h3>
        {events.loading && !events.data ? <span className={s.skel} style={{ height: 80 }} /> : (
          <ol className={s.tl}>
            {evs.map((e) => (
              <li key={e.id} className={s[`ev_${e.type}`]}>
                <span className={s.tlDot} aria-hidden="true" />
                <span className={s.tlText}>
                  <b>{e.type === 'signed' && e.note === 'scan' ? t('Paper contract scanned and saved') : t(EVENT[e.type] || e.type)}</b>
                  <small>
                    <time dateTime={e.at}>{stamp(e.at)}</time>
                    {e.type === 'created' && e.note ? ` · ${t('Template {v}', { v: e.note })}` : ''}
                    {e.by ? ` · ${t('by {name}', { name: e.by })}` : ''}
                  </small>
                  {e.type === 'voided' && e.note && <q className={s.reason}>{t(e.note)}</q>}
                </span>
              </li>
            ))}
            {c.status === 'awaiting_signature' && <li className={s.ev_next}><span className={s.tlDot} aria-hidden="true" /><span className={s.tlText}><b>{t('Waiting for the customer’s signature')}</b><small>{t('Pick-up')} {stamp(c.pickupAt)}</small></span></li>}
            {c.status === 'signed' && <li className={s.ev_next}><span className={s.tlDot} aria-hidden="true" /><span className={s.tlText}><b>{t('Car due back')}</b><small><time dateTime={c.returnAt}>{stamp(c.returnAt)}</time></small></span></li>}
            {events.error && <li className={s.ev_next}><span className={s.tlDot} aria-hidden="true" /><span className={s.tlText}><b>{t('Could not load the activity.')}</b></span></li>}
          </ol>
        )}
      </section>

      {canManage && c.status !== 'voided' && (
        <Button size="md" variant="glass" full className={`${s.cap} ${s.voidBtn}`} onClick={() => setVoiding(true)}>{t('Void contract…')}</Button>
      )}
      </div>

      {viewing && c.path && <Preview path={c.path} title={`${c.no} · ${c.customerName}`} t={t} onClose={() => setViewing(false)} onDownload={run('dl', () => downloadFile(c.path, name || auto))} />}
      {voiding && <VoidDialog c={c} t={t} onCancel={() => setVoiding(false)} onDone={(x) => { setVoiding(false); onSaved(x); toast(t('{no} is voided', { no: c.no })) }} />}
    </div>
  )
}

function VoidDialog({ c, t, onCancel, onDone }) {
  const box = useRef(null)
  const field = useRef(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useDialog(box, () => { if (!busy) onCancel() }, field)
  async function go(e) {
    e.preventDefault()
    if (!reason.trim()) { setErr(t('Write why the contract is voided.')); field.current?.focus(); return }
    setBusy(true); setErr('')
    try { onDone(await api.voidContract(c.id, reason.trim())) } catch (x) { setErr(t(x.message || 'Could not save. Try again.')); setBusy(false) }
  }
  return createPortal(
    <div className={s.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel() }}>
      <form ref={box} tabIndex={-1} className={s.dialog} role="alertdialog" aria-modal="true" aria-labelledby="vd-h" aria-describedby="vd-p" onSubmit={go} noValidate>
        <h3 id="vd-h">{t('Void contract {no}?', { no: c.no })}</h3>
        <p id="vd-p">{[c.customerName, c.carName, c.plate].filter(Boolean).join(' · ')}. {t('It stays in the archive, marked voided, and can’t be signed or used again.')}</p>
        <div className={s.voidField}>
          <label htmlFor="vd-r">{t('Reason')} <span aria-hidden="true">*</span></label>
          <textarea ref={field} id="vd-r" className="input" rows={3} maxLength={500} required aria-required="true" aria-invalid={!!err}
            value={reason} placeholder={t('For example: wrong customer, rental cancelled')} onChange={(e) => { setReason(e.target.value); setErr('') }} />
        </div>
        {err && <p className={s.err} role="alert">{err}</p>}
        <div className={s.dialogBtns}>
          <Button type="button" size="md" variant="glass" className={s.cap} onClick={onCancel} disabled={busy}>{t('Cancel')}</Button>
          <Button type="submit" size="md" className={`${s.cap} ${s.danger}`} loading={busy} disabled={!reason.trim()}>{t('Void contract')}</Button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
