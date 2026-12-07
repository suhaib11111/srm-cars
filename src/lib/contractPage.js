// The last page of the contract, filled in automatically and signed by the customer.
// Drawn on a canvas (A4 at 150 dpi) because the browser writes Kurdish and Arabic names correctly there;
// contractPdf.js then puts it into the PDF after the company's own contract pages.

const W = 1240, H = 1754
const NAVY = '#0A0D14', BLUE = '#2F5FD0', GREY = '#5b6475', LINE = '#d9dee8'
const LATIN = 'Urbanist, "Noto Sans Arabic", system-ui, sans-serif'
const ARABIC = '"Noto Sans Arabic", Urbanist, system-ui, sans-serif'
const hasArabic = (s) => /[؀-ۿ]/.test(String(s || ''))

export const pageDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '—')
const usd = (n) => (n === null || n === undefined || n === '' ? '—' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }))

async function fontsReady() {
  try {
    await Promise.all([
      document.fonts.load(`800 40px ${LATIN}`), document.fonts.load(`600 26px ${LATIN}`),
      document.fonts.load(`500 24px ${ARABIC}`, 'کڕیار'), document.fonts.load(`700 28px ${ARABIC}`, 'کڕیار'),
    ])
  } catch { /* the system font will do */ }
}

function text(ctx, s, x, y, { size = 26, weight = 600, color = NAVY, align = 'left', max } = {}) {
  s = String(s ?? '')
  const rtl = hasArabic(s)
  ctx.direction = rtl ? 'rtl' : 'ltr'
  ctx.textAlign = align
  ctx.fillStyle = color
  let px = size
  ctx.font = `${weight} ${px}px ${rtl ? ARABIC : LATIN}`
  while (max && ctx.measureText(s).width > max && px > 14) { px -= 1; ctx.font = `${weight} ${px}px ${rtl ? ARABIC : LATIN}` }
  ctx.fillText(s, x, y)
}

/**
 * info: { contractNo, code, customerName, customerPhone, car, plate, startsAt, endsAt, price, deposit, addons, fuelOut, kmOut,
 *         staffName, signedAt, templateVersion }
 * signature: a PNG data URL, or null for the preview before signing
 */
export async function drawContractPage(info, signature = null) {
  await fontsReady()
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H)

  // header
  ctx.fillStyle = NAVY; ctx.fillRect(0, 0, W, 170)
  text(ctx, 'SRM CARS', 80, 98, { size: 54, weight: 800, color: '#fff' })
  text(ctx, 'Erbil', 82, 138, { size: 22, weight: 600, color: '#8F9BB3' })
  text(ctx, 'Car rental contract – last page', W - 80, 82, { size: 28, weight: 700, color: '#fff', align: 'right' })
  text(ctx, 'گرێبەستی بەکرێگرتنی ئۆتۆمبێل – لاپەڕەی کۆتایی', W - 80, 128, { size: 24, weight: 600, color: '#C3CAD6', align: 'right' })

  text(ctx, info.contractNo ? `Contract ${info.contractNo}` : `Booking ${info.code || '—'}`, 80, 236, { size: 30, weight: 800, color: BLUE })
  text(ctx, `Date: ${pageDate(info.signedAt || new Date())}`, W - 80, 236, { size: 24, weight: 600, color: GREY, align: 'right' })

  const rows = [
    ['Customer', 'کڕیار', info.customerName],
    ['Phone', 'ژمارەی مۆبایل', info.customerPhone],
    ['Car', 'ئۆتۆمبێل', info.car],
    ['Plate', 'ژمارەی تابلۆ', info.plate || '—'],
    ['Pick-up', 'وەرگرتن', pageDate(info.startsAt)],
    ['Return', 'گەڕاندنەوە', pageDate(info.endsAt)],
    ['Price', 'نرخ', usd(info.price)],
    ['Deposit', 'بارمتە', usd(info.deposit)],
    ['Add-ons', 'زیادەکان', info.addons || '—'],
    ['Fuel / km out', 'سووتەمەنی / کیلۆمەتر', [info.fuelOut || '—', info.kmOut ? `${Number(info.kmOut).toLocaleString('en-US')} km` : '—'].join('  ·  ')],
    ['Staff', 'کارمەند', info.staffName || '—'],
  ]
  let y = 290
  const rowH = 78
  rows.forEach(([en, ku, value], i) => {
    if (i % 2 === 0) { ctx.fillStyle = '#F4F6FA'; ctx.fillRect(60, y, W - 120, rowH) }
    text(ctx, en, 84, y + 34, { size: 24, weight: 700, color: GREY })
    text(ctx, ku, 420, y + 64, { size: 20, weight: 500, color: '#8a93a6', align: 'right' })
    text(ctx, value || '—', 460, y + 52, { size: 30, weight: 700, max: W - 120 - 460 + 40 })
    y += rowH
  })
  ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.strokeRect(60, 290, W - 120, rowH * rows.length)

  // the customer's statement
  y += 50
  text(ctx, 'The customer has read the contract above and agrees to it.', 80, y, { size: 26, weight: 600 })
  text(ctx, 'کڕیار گرێبەستەکەی سەرەوەی خوێندووەتەوە و ڕازییە پێی.', W - 80, y + 46, { size: 24, weight: 500, color: GREY, align: 'right' })

  // signature
  y += 90
  const sx = 80, sw = 640, sh = 230
  ctx.strokeStyle = LINE; ctx.lineWidth = 2
  ctx.setLineDash([10, 8]); ctx.strokeRect(sx, y, sw, sh); ctx.setLineDash([])
  if (signature) {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = signature })
    const k = Math.min((sw - 40) / img.width, (sh - 40) / img.height)
    ctx.drawImage(img, sx + (sw - img.width * k) / 2, y + (sh - img.height * k) / 2, img.width * k, img.height * k)
  } else {
    text(ctx, 'Signature', sx + sw / 2, y + sh / 2 + 10, { size: 26, weight: 600, color: '#b8bfcc', align: 'center' })
  }
  text(ctx, 'Customer signature', sx, y + sh + 40, { size: 22, weight: 700, color: GREY })
  text(ctx, 'واژۆی کڕیار', sx + sw, y + sh + 40, { size: 20, weight: 500, color: GREY, align: 'right' })

  const rx = 780
  text(ctx, 'Handed over by', rx, y + 40, { size: 22, weight: 700, color: GREY })
  text(ctx, info.staffName || '—', rx, y + 84, { size: 28, weight: 700, max: W - 80 - rx })
  text(ctx, 'Signed on', rx, y + 150, { size: 22, weight: 700, color: GREY })
  text(ctx, signature ? pageDate(info.signedAt || new Date()) : '—', rx, y + 194, { size: 28, weight: 700, max: W - 80 - rx })

  // footer
  ctx.fillStyle = LINE; ctx.fillRect(60, H - 110, W - 120, 2)
  const foot = [info.contractNo, `Booking ${info.code || '—'}`, info.templateVersion ? `Template v${info.templateVersion}` : 'No company contract attached', 'SRM CARS · Erbil'].filter(Boolean).join('   ·   ')
  text(ctx, foot, W / 2, H - 60, { size: 20, weight: 600, color: '#8a93a6', align: 'center' })
  return c
}

export const canvasJpeg = (c, q = 0.9) => new Promise((ok) => c.toBlob((b) => b.arrayBuffer().then(ok), 'image/jpeg', q))
