// Sign with a finger or a stylus (signature_pad). onChange gets a PNG data URL, or null when empty.
import { useEffect, useRef, useState } from 'react'
import SignaturePadLib from 'signature_pad'
import { Eraser } from 'lucide-react'
import { useI18n } from '../i18n/I18n'

export default function SignaturePad({ onChange, label }) {
  const { t } = useI18n()
  const canvas = useRef(null)
  const pad = useRef(null)
  const [empty, setEmpty] = useState(true)

  useEffect(() => {
    const c = canvas.current
    const p = new SignaturePadLib(c, { penColor: '#0A0D14', minWidth: 1.2, maxWidth: 3.2 })
    pad.current = p
    const fit = () => {
      const r = Math.max(window.devicePixelRatio || 1, 1)
      const data = p.toData()
      c.width = c.offsetWidth * r; c.height = c.offsetHeight * r
      c.getContext('2d').scale(r, r)
      p.clear(); p.fromData(data)
    }
    fit()
    const end = () => { setEmpty(p.isEmpty()); onChange?.(p.isEmpty() ? null : p.toDataURL('image/png')) }
    p.addEventListener('endStroke', end)
    window.addEventListener('resize', fit)
    return () => { p.removeEventListener('endStroke', end); window.removeEventListener('resize', fit); p.off() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function clear() { pad.current.clear(); setEmpty(true); onChange?.(null) }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ position: 'relative' }}>
        <canvas ref={canvas} aria-label={label || t('Signature')} role="img"
          style={{ width: '100%', height: 220, display: 'block', background: '#fff', borderRadius: 16, border: '2px dashed #b8c2d6', touchAction: 'none', cursor: 'crosshair' }} />
        {empty && <span aria-hidden="true" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#9aa3b5', fontWeight: 700, pointerEvents: 'none' }}>{t('Sign here with your finger')}</span>}
        <span aria-hidden="true" style={{ position: 'absolute', left: 24, right: 24, bottom: 46, borderTop: '1px solid #d5dbe6', pointerEvents: 'none' }} />
      </div>
      <button type="button" className="link" onClick={clear} disabled={empty} style={{ alignSelf: 'flex-end', display: 'inline-flex', alignItems: 'center', gap: 6, opacity: empty ? 0.5 : 1 }}>
        <Eraser size={16} aria-hidden="true" />{t('Clear')}
      </button>
    </div>
  )
}
