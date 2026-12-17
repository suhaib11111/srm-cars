// Pieces both Contracts tabs use: page pictures of a PDF, the preview window, dialogs, the status pill, toasts, files.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m } from 'motion/react'
import { DUR, EASE, SPRING } from '../../lib/motion'
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Download, X, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '../../components'
import api from '../../data/api'
import { pageImage, pdfPages } from '../../lib/pdfView'
import s from './ContractsAdmin.module.css'

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2]
export const STATUS_LABEL = { awaiting_signature: 'Awaiting signature', signed: 'Signed', closed: 'Closed', voided: 'Voided' }

/** Signed green, Awaiting signature amber, Closed grey, Voided red */
export function ContractStatus({ status, t }) {
  return <span className={`${s.pill} ${s[`st_${status}`] || ''}`}>{t(STATUS_LABEL[status] || status)}</span>
}

/** One page of a PDF in the contracts bucket as a picture. Keeps the last picture while a sharper one is drawn (zoom). */
export function usePage(path, n, width, tick = 0) {
  const key = path ? `${path}|${n}` : ''
  const [st, setSt] = useState({ key: '', src: null, error: null })
  useEffect(() => {
    if (!path) return undefined
    let on = true
    pageImage(path, () => api.contractFile(path), n, width)
      .then((src) => on && setSt({ key, src, error: null }), (error) => on && setSt({ key, src: null, error }))
    return () => { on = false }
  }, [key, width, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  return st.key === key ? st : { src: null, error: null }
}

/** Escape closes, Tab stays inside, focus goes back where it was */
export function useDialog(box, onClose, first) {
  useEffect(() => {
    const before = document.activeElement
    const body = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ;(first?.current || box.current)?.focus()
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
      if (e.key !== 'Tab' || !box.current) return
      const all = [...box.current.querySelectorAll('button:not([disabled]), [href], input, textarea, [tabindex]:not([tabindex="-1"])')]
      if (!all.length) return
      const a = all[0], z = all[all.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = body; before?.focus?.() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Small messages at the bottom: saved, uploaded, or what went wrong */
export function useToast() {
  const [toast, setToast] = useState(null) // { text, bad }
  useEffect(() => {
    if (!toast) return undefined
    const id = setTimeout(() => setToast(null), toast.bad ? 5000 : 3000) // problems stay a little longer to read
    return () => clearTimeout(id)
  }, [toast])
  const view = createPortal(
    <div className={s.toastWrap} role="status" aria-live="polite">
      <AnimatePresence>
        {toast && (
          <m.div key={toast.at} className={`${s.toast}${toast.bad ? ` ${s.toastBad}` : ''}`}
            initial={{ opacity: 0, y: -24 }} animate={{ opacity: 1, y: 0, transition: SPRING }} exit={{ opacity: 0, y: -16, transition: { duration: DUR.fast, ease: EASE.exit } }}>
            {toast.bad ? <AlertCircle aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}<span>{toast.text}</span>
          </m.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  )
  return [view, (text, bad = false) => setToast({ text, bad, at: Date.now() })]
}

/** Download a private file under the given name */
export async function downloadFile(path, name) {
  const url = await api.contractLink(path, { download: name })
  const a = document.createElement('a')
  a.href = url; a.download = name; a.rel = 'noopener'
  document.body.appendChild(a); a.click(); a.remove()
}

/** Print a PDF: the browser's print window. Where a page can't print a PDF by itself, it opens in a new tab to print from there. */
export async function printFile(path) {
  const w = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? window.open('', '_blank') : null
  const url = URL.createObjectURL(await api.contractFile(path))
  if (w) { w.location.href = url; return }
  const f = document.createElement('iframe')
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'
  f.src = url
  f.onload = () => {
    try { f.contentWindow.focus(); f.contentWindow.print() } catch { window.open(url, '_blank', 'noopener') }
    setTimeout(() => { f.remove(); URL.revokeObjectURL(url) }, 60e3)
  }
  document.body.appendChild(f)
}

function Thumb({ path, n, current, onPick, t }) {
  const pic = usePage(path, n, 96)
  return (
    <button type="button" aria-current={current} aria-label={t('Page {n}', { n })} onClick={onPick}>
      {pic.src ? <img src={pic.src} alt="" /> : <span className={`${s.skel} ${s.fill}`} />}
      <span>{n}</span>
    </button>
  )
}

/** A PDF page by page, with zoom: a template version or a signed contract */
export function Preview({ path, title, pages = 1, onClose, onDownload, t }) {
  const box = useRef(null)
  const closeBtn = useRef(null)
  const [n, setN] = useState(1)
  const [total, setTotal] = useState(pages || 1)
  const [zi, setZi] = useState(2)
  const [tick, setTick] = useState(0)
  const narrow = window.innerWidth < 700
  const width = Math.round(Math.min(820, window.innerWidth - (narrow ? 24 : 220)) * ZOOMS[zi])
  const page = usePage(path, n, width, tick)
  useDialog(box, onClose, closeBtn)
  useEffect(() => { pdfPages(path, () => api.contractFile(path)).then(setTotal, () => {}) }, [path])
  const list = Array.from({ length: total }, (_, i) => i + 1)

  return createPortal(
    <div className={s.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} tabIndex={-1} className={s.modal} role="dialog" aria-modal="true" aria-label={title}>
        <div className={s.mHead}>
          <span className={s.mTitle}>{title}</span>
          <button type="button" className={s.tool} disabled={n <= 1} onClick={() => setN(n - 1)} aria-label={t('Previous page')}><ChevronLeft className={s.flip} /></button>
          <span className={s.num} aria-live="polite">{n} / {total}</span>
          <button type="button" className={s.tool} disabled={n >= total} onClick={() => setN(n + 1)} aria-label={t('Next page')}><ChevronRight className={s.flip} /></button>
          <span className={s.sep} />
          <button type="button" className={s.tool} disabled={zi === 0} onClick={() => setZi(zi - 1)} aria-label={t('Zoom out')}><ZoomOut /></button>
          <span className={`${s.num} ${s.hideSm}`}>{Math.round(ZOOMS[zi] * 100)}%</span>
          <button type="button" className={s.tool} disabled={zi === ZOOMS.length - 1} onClick={() => setZi(zi + 1)} aria-label={t('Zoom in')}><ZoomIn /></button>
          {onDownload && <button type="button" className={`${s.tool} ${s.hideSm}`} onClick={onDownload} aria-label={t('Download')}><Download /></button>}
          <button ref={closeBtn} type="button" className={s.tool} onClick={onClose} aria-label={t('Close')}><X /></button>
        </div>
        <div className={s.mBody}>
          {total > 1 && (
            <div className={s.mThumbs}>
              {list.map((i) => <Thumb key={i} path={path} n={i} t={t} current={i === n} onPick={() => setN(i)} />)}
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
