// Word contract templates (.docx): find the {blanks}, fill them in, show the pages, and turn them into PDF pages.
// Loaded only when a Word template is used (uploading one, or signing with one), so the app stays small.
//   docxtemplater + pizzip: fill the blanks (also when Word split a blank into pieces)
//   docx-preview:           lay the Word pages out in the browser
//   html-to-image:          take a picture of each page (the browser writes Kurdish and Arabic correctly)
import PizZip from 'pizzip'
import Docxtemplater from 'docxtemplater'
import { renderAsync } from 'docx-preview'
import { toCanvas } from 'html-to-image'

// blanks are looked up exactly as written, so "{ customer_name }" and "{customer_name}" both work (see contractBlanks.js)
const lookup = (tag) => ({ get: (scope) => (tag === '.' ? scope : scope[tag]) })

function friendly(e) {
  const first = e?.properties?.errors?.[0]?.properties || e?.properties || {}
  const near = first.xtag || first.context || ''
  if (/unclosed|unopened|duplicate/i.test(`${first.id || ''} ${first.explanation || ''}`)) {
    return new Error(`A blank in this Word file is broken${near ? ` near “${String(near).slice(0, 40)}”` : ''}. Every blank needs { and } around one name, like {customer_name}.`)
  }
  return new Error('This Word file could not be read. Save it again in Word as .docx and try once more.')
}

function open(bytes, parser = lookup) {
  let zip
  try { zip = new PizZip(bytes) } catch { throw new Error('This Word file could not be opened. Use a .docx file saved by Word.') }
  try { return new Docxtemplater(zip, { parser, paragraphLoop: true, linebreaks: true, nullGetter: () => '' }) } catch (e) { throw friendly(e) }
}

/** The {blanks} in a Word file, in the order they appear (each one once) */
export function readBlanks(bytes) {
  const tags = new Set()
  open(bytes, (tag) => { tags.add(tag); return lookup(tag) }) // the parser sees every blank while the file is read
  return [...tags].filter((x) => x && x.trim() && x !== '.')
}

/** The Word file with every blank filled in */
export function fillWord(bytes, values) {
  const doc = open(bytes)
  try { doc.render(values) } catch (e) { throw friendly(e) }
  return doc.getZip().generate({ type: 'uint8array', compression: 'DEFLATE' })
}

const OPTIONS = {
  className: 'docx', inWrapper: true, ignoreWidth: false, ignoreHeight: false, ignoreFonts: false, breakPages: true,
  ignoreLastRenderedPageBreak: false, // Word marks where its pages ended: the pages match what the owner saw in Word
  experimental: true, useBase64URL: true, renderHeaders: true, renderFooters: true, renderFootnotes: true, renderEndnotes: true,
  renderComments: false, renderChanges: false,
}

// Word's own default look where the file doesn't name a font (not the app's font)
export const WORD_FONT = 'Calibri, Carlito, "Segoe UI", Arial, "Noto Sans Arabic", sans-serif'

/** Show the Word pages in an element (the signing sheet and the template preview) */
export async function showWord(bytes, el) {
  el.replaceChildren()
  el.style.fontFamily = WORD_FONT
  el.style.color = '#000'
  el.style.letterSpacing = 'normal'
  try { await renderAsync(new Blob([bytes]), el, el, OPTIONS) } catch { throw new Error('This Word file could not be shown. Save it again in Word as .docx and try once more.') }
  return [...el.querySelectorAll('section.docx')]
}

const settle = async (el) => {
  try { await document.fonts?.ready } catch { /* fine */ }
  await Promise.all([...el.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((ok) => { i.onload = ok; i.onerror = ok }))))
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
}

const toJpeg = (c) => new Promise((ok) => c.toBlob((b) => b.arrayBuffer().then(ok), 'image/jpeg', 0.9))

/** Where a page may be cut: between paragraphs, table rows, and lines of long paragraphs (px from the top of the page) */
function cutPoints(sec, contentH) {
  const top = sec.getBoundingClientRect().top
  const pts = new Set()
  const add = (y) => pts.add(Math.round(y - top))
  for (const el of sec.querySelectorAll('article > *')) {
    if (el.tagName === 'TABLE') { el.querySelectorAll('tr').forEach((tr) => add(tr.getBoundingClientRect().bottom)); continue }
    const r = el.getBoundingClientRect()
    if (r.height > contentH / 3) {
      const range = document.createRange(); range.selectNodeContents(el)
      for (const line of range.getClientRects()) add(line.bottom)
    }
    add(r.bottom)
  }
  return [...pts].sort((a, b) => a - b)
}

/** One Word page as one or more A4 pictures. A page longer than the paper (no page breaks in Word) is cut between lines. */
async function sectionPages(sec, scale) {
  const cs = getComputedStyle(sec)
  const w = sec.offsetWidth, full = sec.offsetHeight
  const pageH = parseFloat(cs.minHeight) || Math.round(w * 1.4142)
  const padTop = parseFloat(cs.paddingTop) || 0, padBottom = parseFloat(cs.paddingBottom) || 0
  const shot = await toCanvas(sec, {
    pixelRatio: scale, width: w, height: full, backgroundColor: '#ffffff', // the fonts the pages use go into the picture too
    style: { margin: '0', boxShadow: 'none', transform: 'none' },
  })
  const pt = (px) => px * 0.75
  if (full <= pageH + 2) return [{ jpeg: await toJpeg(shot), w: pt(w), h: pt(Math.max(full, pageH)) }]

  const contentH = pageH - padTop - padBottom
  const pts = cutPoints(sec, contentH)
  const out = []
  let start = 0, first = true
  while (start < full - padBottom - 1) {
    const limit = first ? pageH - padBottom : start + contentH // page 1 keeps its own top margin; the next ones get the same margin
    let cut = pts.filter((y) => y > start + 24 && y <= limit).pop()
    if (!cut || cut > full) cut = Math.min(limit, full)
    const page = document.createElement('canvas')
    page.width = Math.round(w * scale); page.height = Math.round(pageH * scale)
    const ctx = page.getContext('2d')
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, page.width, page.height)
    const y0 = first ? 0 : padTop
    ctx.drawImage(shot, 0, start * scale, shot.width, (cut - start) * scale, 0, y0 * scale, shot.width, (cut - start) * scale)
    out.push({ jpeg: await toJpeg(page), w: pt(w), h: pt(pageH) })
    start = cut; first = false
    if (out.length > 60) break // a broken file: never loop for ever
  }
  return out
}

/** The Word file as page pictures for the PDF: [{ jpeg, w, h }] (w and h in PDF points) */
export async function wordPages(bytes, { scale = 2 } = {}) {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:1400px;pointer-events:none;'
  document.body.appendChild(host)
  try {
    const secs = await showWord(bytes, host)
    if (!secs.length) throw new Error('This Word file has no pages.')
    await settle(host)
    const out = []
    for (const sec of secs) out.push(...(await sectionPages(sec, scale)))
    return out
  } finally { host.remove() }
}
