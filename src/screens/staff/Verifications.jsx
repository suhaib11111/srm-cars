// Verifications: every customer's ID and licence photos, checked by a person. Approve, or Reject with a reason the customer sees.
// Nothing is verified automatically (schema-10.sql). The pieces below are also used on New rental, Customers and the hand-over.
import { useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { Check, CircleAlert, Clock, ShieldCheck, X } from 'lucide-react'
import { Button, Chip } from '../../components'
import { Empty, ErrorNote, Loading } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { DOC_KINDS } from '../../lib/cardPhoto'
import { telLink } from '../../lib/config'
import { useLoad } from '../../state/App'
import { DUR, enter, exit, SPRING, stagger } from '../../lib/motion'
import d from './Desk.module.css'
import s from './Contracts.module.css'

export const DOC_LABEL = { id_front: 'ID – front', id_back: 'ID – back', licence_front: 'Licence – front', licence_back: 'Licence – back' }

/** pending (something to check) | rejected | verified (all four) | none | missing (some photos still to come) */
export function docsState(docs = []) {
  if (docs.some((x) => x.status === 'pending')) return 'pending'
  if (docs.some((x) => x.status === 'rejected')) return 'rejected'
  if (DOC_KINDS.every((k) => docs.some((x) => x.kind === k && x.status === 'verified'))) return 'verified'
  return docs.length ? 'missing' : 'none'
}

export function DocBadge({ state, count = 0 }) {
  const { t } = useI18n()
  const map = {
    verified: [ShieldCheck, t('Verified'), 'b_verified'], pending: [Clock, t('Pending check'), 'b_pending'],
    rejected: [CircleAlert, t('Rejected'), 'b_rejected'], none: [null, t('No photos yet'), 'b_none'], missing: [Clock, t('{n} of 4 photos', { n: count }), 'b_none'],
  }
  const [Icon, label, cls] = map[state] || map.none
  return <span className={`${s.badge} ${s[cls]}`}>{Icon && <Icon aria-hidden="true" />}{label}</span>
}

/** The four photos in order: ID front, ID back, licence front, licence back. Tap one to open it big. */
export function DocGrid({ docs = [], wide = false }) {
  const { t } = useI18n()
  const word = { verified: t('Verified'), pending: t('Pending check'), rejected: t('Rejected') }
  return (
    <div className={`${s.docs}${wide ? ' ' + s.docsWide : ''}`}>
      {DOC_KINDS.map((k) => {
        const x = docs.find((y) => y.kind === k)
        return (
          <figure key={k} className={s.doc}>
            {x?.url ? <a href={x.url} target="_blank" rel="noreferrer" aria-label={t(DOC_LABEL[k])}><img src={x.url} alt={t(DOC_LABEL[k])} loading="lazy" /></a>
              : <div className={s.docEmpty}>{x ? t('Demo photo') : t('Not uploaded')}</div>}
            <figcaption>{x && <i className={s['d_' + x.status]} aria-hidden="true" />}{t(DOC_LABEL[k])}{x ? ' · ' + word[x.status] : ''}</figcaption>
          </figure>
        )
      })}
    </div>
  )
}

const REASONS = ['Photo is blurry', 'Part of the card is cut off', 'The card has expired', 'Name does not match the account', 'Wrong card']

/** Approve all four, or Reject (some or all) with a reason */
export function ReviewActions({ customerId, docs = [], onDone }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [kinds, setKinds] = useState(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const present = DOC_KINDS.filter((k) => docs.some((x) => x.kind === k))
  const picked = kinds || present
  const canApprove = present.length === 4 && docs.some((x) => x.status !== 'verified')

  async function run(kind, fn) {
    setBusy(kind); setErr('')
    try { await fn(); setOpen(false); setReason(''); setKinds(null); onDone?.() } catch (x) { setErr(t(x.message)) } finally { setBusy('') }
  }
  if (!present.length) return null
  return (
    <div className={s.review}>
      {!open ? (
        <div className={s.btns}>
          {canApprove && <Button size="md" icon={<Check />} loading={busy === 'ok'} onClick={() => run('ok', () => api.reviewDocs(customerId, true))}>{t('Approve')}</Button>}
          <Button size="md" variant="glass" icon={<X />} onClick={() => setOpen(true)}>{t('Reject')}</Button>
          {present.length < 4 && <span className={s.faint} style={{ alignSelf: 'center' }}>{t('Approve is possible when all 4 photos are in.')}</span>}
        </div>
      ) : (
        <>
          <div className={s.quick} role="group" aria-label={t('Reason')}>
            {REASONS.map((r) => <button key={r} type="button" onClick={() => setReason(t(r))}>{t(r)}</button>)}
          </div>
          <label className="sr-only" htmlFor={`why-${customerId}`}>{t('Reason')}</label>
          <textarea id={`why-${customerId}`} className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('Why? The customer sees this.')} />
          <div className={s.which} role="group" aria-label={t('Which photos')}>
            {present.map((k) => (
              <label key={k}><input type="checkbox" checked={picked.includes(k)} onChange={(e) => setKinds(e.target.checked ? [...picked, k] : picked.filter((x) => x !== k))} />{t(DOC_LABEL[k])}</label>
            ))}
          </div>
          <div className={s.btns}>
            <Button size="md" variant="glass" className="danger-text" loading={busy === 'no'} disabled={!reason.trim() || !picked.length}
              onClick={() => run('no', () => api.reviewDocs(customerId, false, reason.trim(), picked.length === present.length ? null : picked))}>{t('Reject photos')}</Button>
            <Button size="md" variant="glass" onClick={() => { setOpen(false); setErr('') }}>{t('Cancel')}</Button>
          </div>
        </>
      )}
      {err && <p className={s.err} role="alert">{err}</p>}
    </div>
  )
}

/* ───────── the page ───────── */
export default function Verifications() {
  const { t, dayTime } = useI18n()
  const q = useLoad(() => api.verificationList(), [], 30e3)
  const [f, setF] = useState('pending')
  const people = q.data?.people || []
  const byCustomer = {}
  for (const x of q.data?.docs || []) (byCustomer[x.customerId] ||= []).push(x)
  const groups = Object.entries(byCustomer).map(([id, docs]) => ({
    id, docs, person: people.find((p) => p.id === id) || { id, fullName: '', phone: '', email: '' },
    state: docsState(docs), last: docs.reduce((m, x) => (String(x.uploadedAt) > m ? String(x.uploadedAt) : m), ''),
  })).sort((a, z) => (f === 'pending' ? a.last.localeCompare(z.last) : z.last.localeCompare(a.last))) // oldest waiting first
  const count = (st) => groups.filter((g) => (st === 'verified' ? g.state === 'verified' : g.state === st)).length
  const shown = groups.filter((g) => f === 'all' || g.state === f)

  const order = shown.map((g) => g.id).join()
  return (
    <div className={d.page}>
      <header className={d.top}>
        <div>
          <h1>{t('Verifications')}</h1>
          <p className={d.when}>{t('Check each ID and licence by eye. Nothing is approved automatically.')}</p>
        </div>
      </header>
      <div className={d.chips} role="group" aria-label={t('Show')}>
        {[['pending', 'To check'], ['rejected', 'Rejected'], ['verified', 'Verified'], ['all', 'Everyone']].map(([v, l]) => (
          <Chip key={v} tone="lime" group="verify" selected={f === v} onClick={() => setF(v)}>{t(l)}{v !== 'all' ? ` · ${count(v)}` : ''}</Chip>
        ))}
      </div>
      <ErrorNote error={q.error} onRetry={q.reload} />
      {q.loading && !q.data ? <Loading rows={3} height={200} /> : shown.length ? (
        <div className={s.list} style={{ position: 'relative' }}>
          {/* approved / rejected: the card shrinks away and the ones below slide up into its place */}
          <AnimatePresence initial mode="popLayout">
          {shown.map((g, i) => (
            <m.article key={g.id} className={`${d.card} ${s.person}`} layout layoutDependency={order} transition={{ layout: SPRING }}
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: enter(DUR.slow, stagger(i)) }}
              exit={{ opacity: 0, scale: 0.94, transition: exit(DUR.base) }}>
              <div className={s.who}>
                <span>
                  <b>{g.person.fullName || t('No name yet')}</b>
                  <small dir="ltr">{[g.person.phone, g.person.email].filter(Boolean).join(' · ')}</small>
                </span>
                <DocBadge state={g.state} count={g.docs.length} />
              </div>
              <p className={s.faint}>{t('Last upload {time}', { time: dayTime(g.last) })}{g.person.phone && <> · <a className="link" href={telLink(g.person.phone)}>{t('Call')}</a></>}</p>
              <DocGrid docs={g.docs} />
              {g.docs.filter((x) => x.status === 'rejected' && x.reason).slice(0, 1).map((x) => <p key="r" className={s.reason}>{t('Rejected: {reason}', { reason: x.reason })}</p>)}
              <ReviewActions customerId={g.id} docs={g.docs} onDone={q.reload} />
            </m.article>
          ))}
          </AnimatePresence>
        </div>
      ) : <Empty title={f === 'pending' ? t('Nothing to check') : t('No one here')} text={f === 'pending' ? t('New ID and licence photos from customers show up here.') : t('Try another filter.')} />}
    </div>
  )
}
