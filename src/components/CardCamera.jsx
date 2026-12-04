// Full-screen camera with a card-shaped frame, for the national ID and the driving licence.
// Opens the back camera straight away; the photo is cut to the frame, checked (blurry / dark) and made ~300 KB.
// Camera blocked or missing (e.g. a plain http:// link) → the phone's own camera through a file input.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Check, ImagePlus, RotateCcw, X } from 'lucide-react'
import { useI18n } from '../i18n/I18n'
import { checkPhoto, compressCard, cropVideo, DOC_SIDE, DOC_TITLE, fileToCanvas, PROBLEM_TEXT } from '../lib/cardPhoto'
import s from './CardCamera.module.css'

/**
 * kinds:   the photos to take, in order, e.g. ['id_front', 'id_back', 'licence_front', 'licence_back']
 * onPhoto: async (kind, blob) after "Use photo" (upload it or keep it); a thrown error shows on the screen
 * onClose: (finished) when all photos are taken, or the person closes the camera
 */
export default function CardCamera({ kinds, onPhoto, onClose }) {
  const { t } = useI18n()
  const [i, setI] = useState(0)
  const kind = kinds[i]
  const video = useRef(null)
  const stage = useRef(null)
  const frame = useRef(null)
  const stream = useRef(null)
  const [cam, setCam] = useState('starting') // starting | on | blocked
  const [shot, setShot] = useState(null) // { url, blob, problem }
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    let alive = true
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setCam('blocked'); return }
      try {
        const st = await navigator.mediaDevices.getUserMedia({
          audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        })
        if (!alive) { st.getTracks().forEach((x) => x.stop()); return }
        stream.current = st
        video.current.srcObject = st
        await video.current.play().catch(() => {})
        setCam('on')
      } catch { if (alive) setCam('blocked') }
    })()
    const key = (e) => { if (e.key === 'Escape') onClose(false) }
    window.addEventListener('keydown', key)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      alive = false
      stream.current?.getTracks().forEach((x) => x.stop())
      window.removeEventListener('keydown', key)
      document.body.style.overflow = overflow
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function show(canvas) {
    const q = checkPhoto(canvas)
    const blob = await compressCard(canvas)
    setErr('')
    setShot({ url: URL.createObjectURL(blob), blob, problem: q.problem })
  }
  function take() {
    const v = video.current
    if (!v?.videoWidth || !frame.current) return
    show(cropVideo(v, stage.current.getBoundingClientRect(), frame.current.getBoundingClientRect()))
  }
  async function pick(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!f.type.startsWith('image/')) { setErr(t('Please choose a photo.')); return }
    try { await show(await fileToCanvas(f)) } catch (x) { setErr(t(x.message)) }
  }
  function retake() { if (shot) URL.revokeObjectURL(shot.url); setShot(null); setErr('') }
  async function use() {
    setBusy(true); setErr('')
    try {
      await onPhoto(kind, shot.blob)
      URL.revokeObjectURL(shot.url); setShot(null)
      if (i + 1 < kinds.length) setI(i + 1)
      else onClose(true)
    } catch (x) { setErr(t(x.message || 'Could not save. Try again.')) } finally { setBusy(false) }
  }

  return createPortal(
    <div className={s.wrap} role="dialog" aria-modal="true" aria-label={t('Photo of the card')}>
      <header className={s.top}>
        <button type="button" className={s.round} onClick={() => onClose(false)} aria-label={t('Close')}><X aria-hidden="true" /></button>
        <div className={s.title}>
          <b>{t(DOC_TITLE[kind])} · {t(DOC_SIDE[kind])}</b>
          {kinds.length > 1 && <small>{t('Photo {a} of {b}', { a: i + 1, b: kinds.length })}</small>}
        </div>
        <span className={s.dots} aria-hidden="true">{kinds.map((k, n) => <i key={k} className={n < i ? s.dotDone : n === i ? s.dotOn : ''} />)}</span>
      </header>

      <div className={s.stage} ref={stage}>
        <video ref={video} className={s.video} playsInline muted autoPlay style={{ opacity: cam === 'on' && !shot ? 1 : 0 }} />
        {cam === 'on' && !shot && (
          <>
            <div className={s.frame} ref={frame}><i /><i /><i /><i /></div>
            <p className={s.hint}>{t('Fit the card inside the frame')}</p>
          </>
        )}
        {cam === 'starting' && !shot && <p className={s.hint}>{t('Starting the camera…')}</p>}
        {cam === 'blocked' && !shot && (
          <div className={s.blocked}>
            <Camera aria-hidden="true" />
            <p>{t('The camera could not open here. Take the photo with your phone camera instead: hold it flat, close, with good light.')}</p>
            <label className={s.bigBtn}>
              <Camera aria-hidden="true" />{t('Open the camera')}
              <input type="file" accept="image/*" capture="environment" onChange={pick} />
            </label>
          </div>
        )}
        {shot && <img src={shot.url} className={s.preview} alt={t('Your photo')} />}
      </div>

      <footer className={s.bottom}>
        {err && <p className={s.problem} role="alert">{err}</p>}
        {shot ? (
          <>
            {shot.problem && <p className={s.problem} role="alert">{t(PROBLEM_TEXT[shot.problem])}</p>}
            <div className={s.pair}>
              <button type="button" className={s.ghost} onClick={retake} disabled={busy}><RotateCcw aria-hidden="true" />{t('Retake')}</button>
              {!shot.problem && <button type="button" className={s.main} onClick={use} disabled={busy}><Check aria-hidden="true" />{busy ? t('Saving…') : t('Use photo')}</button>}
            </div>
          </>
        ) : (
          <div className={s.shutterRow}>
            <label className={s.side}>
              <ImagePlus aria-hidden="true" /><span>{t('Upload a photo')}</span>
              <input type="file" accept="image/*" onChange={pick} />
            </label>
            <button type="button" className={s.shutter} onClick={take} disabled={cam !== 'on'} aria-label={t('Take the photo')} />
            <span className={s.side} aria-hidden="true" />
          </div>
        )}
      </footer>
    </div>,
    document.body,
  )
}
