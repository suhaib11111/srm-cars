// Contracts (staff, manager and owner): every signed rental agreement, and the contract template's versions.
//   Signed contracts:      who signed, which car, when, and on which version (ContractArchive.jsx)
//   Template & versions:   the active contract (PDF or Word with {blanks}) and every old version (ContractTemplates.jsx)
// Staff see and sign; only the manager or the owner voids contracts, renames closed ones and uploads templates.
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CarFront, ChevronRight, FileClock, FileSignature, FileSpreadsheet, FileText, Plus } from 'lucide-react'
import { Button } from '../../components'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { useApp, useLoad } from '../../state/App'
import { dayOnly, stamp } from '../../lib/contractBlanks'
import ContractArchive, { shownName } from './ContractArchive'
import ContractTemplates from './ContractTemplates'
import { STATUS_LABEL, useToast } from './contractKit'
import d from './Desk.module.css'
import s from './ContractsAdmin.module.css'

const ERBIL = 3 * 3600e3 // Erbil is UTC+3 all year
const DAY = 864e5
const iso = (ms) => new Date(ms).toISOString()
/** Erbil midnight of the day that holds ms */
const midnight = (ms) => { const x = new Date(ms + ERBIL); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()) - ERBIL }
/** The date filter as times: { from, to } (to is the first moment after the range) */
function rangeOf(range, from, to) {
  const today = midnight(Date.now())
  if (range === 'week') return { from: iso(today - new Date(today + ERBIL).getUTCDay() * DAY), to: null } // weeks start on Sunday
  if (range === '30d') return { from: iso(today - 29 * DAY), to: null }
  if (range === 'year') return { from: iso(Date.UTC(new Date(today + ERBIL).getUTCFullYear(), 0, 1) - ERBIL), to: null }
  if (range === 'custom') {
    const at = (v) => (v ? Date.parse(`${v}T00:00:00Z`) - ERBIL : null)
    return { from: from ? iso(at(from)) : null, to: to ? iso(at(to) + DAY) : null }
  }
  return { from: null, to: null }
}
const START = { q: '', status: 'all', range: 'all', from: '', to: '', carId: '' }

/** The search waits until typing stops for a moment (250 ms) */
function useSettled(value, ms) {
  const [v, setV] = useState(value)
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id) }, [value, ms])
  return value.trim() ? v : value // clearing the search shows everything straight away
}

export default function Contracts() {
  const { t } = useI18n()
  const { profile } = useApp()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'templates' ? 'templates' : 'signed'
  const canManage = ['manager', 'owner'].includes(profile?.role)
  const [toastView, toast] = useToast()
  const [f, setF] = useState(START)
  const [tick, setTick] = useState(0)
  const [exporting, setExporting] = useState(false)
  const search = useSettled(f.q, 250)
  const query = useMemo(() => ({ search: search.trim(), status: f.status, carId: f.carId ? +f.carId : null, ...rangeOf(f.range, f.from, f.to) }), [search, f.status, f.carId, f.range, f.from, f.to])
  const stats = useLoad(() => api.contractStats(), [tick], 60e3)
  const tpl = useLoad(() => api.activeContract(), [tick])
  const st = stats.data || {}
  const loadingStats = stats.loading && !stats.data
  const changed = () => setTick((n) => n + 1)
  const go = (v) => setParams(v === 'templates' ? { view: 'templates' } : {}, { replace: true })
  const show = (status) => { setF((o) => ({ ...o, status })); go('signed') }
  const newContract = () => nav('/staff?tab=rent')

  async function exportList() {
    setExporting(true)
    try {
      const rows = await api.contractsAll(query)
      if (!rows.length) return toast(t('Nothing to export: no contracts match the filters.'), true)
      const head = ['Contract no.', 'Status', 'Template', 'Customer', 'Customer ID', 'Phone', 'Car', 'Plate', 'Pick-up', 'Return', 'Signed', 'Closed', 'Voided', 'Void reason', 'Handled by', 'PDF file name']
      const cell = (v) => { const x = String(v ?? ''); return /[",\n\r;]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x }
      const when = (x) => (x ? stamp(x) : '')
      const lines = [head.map((h) => cell(t(h))).join(',')].concat(rows.map((c) => [
        c.no, t(STATUS_LABEL[c.status] || c.status), c.templateVersion ? `v${c.templateVersion}` : '', c.customerName, c.customerNo, c.customerPhone,
        c.carName, c.plate, when(c.pickupAt), when(c.returnAt), when(c.signedAt), when(c.closedAt), when(c.voidedAt), c.voidReason, c.staffName, shownName(c),
      ].map(cell).join(',')))
      const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }) // the BOM: Excel reads Kurdish and Arabic names right
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `SRM-contracts-${new Date(Date.now() + ERBIL).toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 30e3)
      toast(rows.length === 1 ? t('1 contract exported') : t('{n} contracts exported', { n: rows.length }))
    } catch (x) { toast(t(x.message || 'Could not export. Try again.'), true) } finally { setExporting(false) }
  }

  const active = tpl.data
  const cards = [
    { key: 'month', icon: FileSignature, label: 'Signed this month', value: st.signed_month, note: t('Erbil time') },
    { key: 'await', icon: FileClock, label: 'Awaiting signature', value: st.awaiting, tone: 'amber',
      note: st.awaiting_today ? t('{n} picking up today', { n: st.awaiting_today }) : t('None picking up today'), onClick: () => show('awaiting_signature') },
    { key: 'out', icon: CarFront, label: 'Cars out on contract', value: st.out, tone: 'green',
      note: st.due_week ? t('{n} due back within 7 days', { n: st.due_week }) : t('None due back this week'), onClick: () => show('signed') },
    { key: 'tpl', icon: FileText, label: 'Active template', value: active ? `v${active.version}` : '—',
      note: active ? t('since {date}', { date: dayOnly(active.activatedAt || active.createdAt) }) : t('No contract uploaded yet'), onClick: () => go('templates'), loading: tpl.loading && !tpl.data },
  ]

  return (
    <div className={d.page}>
      <header className={s.head}>
        <div>
          <nav className={s.crumbs} aria-label={t('Breadcrumb')}>
            <Link to="/staff">{t('Office')}</Link><ChevronRight aria-hidden="true" className={s.flip} /><span aria-current="page">{t('Contracts')}</span>
          </nav>
          <h1>{t('Contracts')}</h1>
          <p className={s.sub}>{t('Every signed rental agreement in one place: who signed, which car, when, and on which contract version.')}</p>
        </div>
        <div className={s.headBtns}>
          <Button size="md" variant="glass" className={s.cap} icon={<FileSpreadsheet />} loading={exporting} onClick={exportList}>{t('Export list')}</Button>
          <Button size="md" className={s.cap} icon={<Plus />} onClick={newContract}>{t('New contract for hand-over')}</Button>
        </div>
      </header>

      <div className={s.stats}>
        {cards.map((c) => {
          const body = <>
            <span className={`${s.statIcon}${c.tone ? ` ${s[`tone_${c.tone}`]}` : ''}`}><c.icon aria-hidden="true" /></span>
            <span className={s.statText}>
              {(c.key === 'tpl' ? c.loading : loadingStats) ? <span className={s.skel} style={{ height: 30, width: 56 }} /> : <b>{c.value ?? '—'}</b>}
              <span className={s.statLabel}>{t(c.label)}</span>
            </span>
            <small className={s.statNote}>{(c.key === 'tpl' ? c.loading : loadingStats) ? '' : c.note}</small>
          </>
          return c.onClick
            ? <button key={c.key} type="button" className={s.stat} onClick={c.onClick}>{body}</button>
            : <div key={c.key} className={s.stat}>{body}</div>
        })}
      </div>

      <div className={s.tabs} role="tablist" aria-label={t('Contracts')}>
        {[['signed', 'Signed contracts'], ['templates', 'Template & versions']].map(([k, label]) => (
          <button key={k} type="button" role="tab" id={`tab-${k}`} aria-controls={`panel-${k}`} aria-selected={view === k} tabIndex={view === k ? 0 : -1}
            className={view === k ? s.tabOn : ''} onClick={() => go(k)}
            onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const n = k === 'signed' ? 'templates' : 'signed'; go(n); document.getElementById(`tab-${n}`)?.focus() } }}>
            {t(label)}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${view}`} aria-labelledby={`tab-${view}`}>
        {view === 'signed'
          ? <ContractArchive t={t} f={f} setF={setF} query={query} canManage={canManage} toast={toast} onChanged={changed} onNew={newContract} tick={tick} />
          : <ContractTemplates t={t} canEdit={canManage} toast={toast} onChanged={changed} />}
      </div>
      {toastView}
    </div>
  )
}
