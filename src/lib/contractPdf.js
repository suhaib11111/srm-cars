// PDFs for contracts (pdf-lib). Loaded only when needed, so the car menu stays small.
import { PDFDocument } from 'pdf-lib'

const A4 = [595.28, 841.89]
// some browsers can't make JPEGs and hand back a PNG: embed whichever it is
const embedImage = (doc, bytes) => { const b = new Uint8Array(bytes); return b[0] === 0xff && b[1] === 0xd8 ? doc.embedJpg(b) : doc.embedPng(b) }

async function imageJpeg(file) {
  let img
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch {
    img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('This photo could not be opened. Try another one.')); i.src = URL.createObjectURL(file) })
  }
  const k = Math.min(1, 2200 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(img, 0, 0, c.width, c.height)
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85))
  return { bytes: await blob.arrayBuffer(), w: c.width, h: c.height }
}

const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '')

/** The company's contract or a scanned paper contract: PDFs and photos, in the order chosen → one PDF */
export async function filesToPdf(files) {
  const out = await PDFDocument.create()
  for (const f of files) {
    if (isPdf(f)) {
      let src
      try { src = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true }) } catch { throw new Error('This PDF could not be opened. Try another file.') }
      ;(await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p))
    } else if (f.type.startsWith('image/')) {
      const { bytes, w, h } = await imageJpeg(f)
      const img = await embedImage(out, bytes)
      const [pw, ph] = w > h ? [A4[1], A4[0]] : A4 // a wide photo gets a wide page
      const k = Math.min((pw - 24) / w, (ph - 24) / h)
      out.addPage([pw, ph]).drawImage(img, { x: (pw - w * k) / 2, y: (ph - h * k) / 2, width: w * k, height: h * k })
    } else {
      throw new Error('Use a PDF or a photo (JPG or PNG).')
    }
  }
  if (!out.getPageCount()) throw new Error('Choose a file first.')
  out.setProducer('SRM CARS')
  return { bytes: await out.save(), pages: out.getPageCount() }
}

async function addPictures(out, pages) {
  for (const p of pages) {
    const img = await embedImage(out, p.jpeg)
    out.addPage([p.w, p.h]).drawImage(img, { x: 0, y: 0, width: p.w, height: p.h })
  }
}

/** Page pictures (a Word template, from wordContract.js) → one PDF: the preview of a Word template */
export async function picturesToPdf(pages, title = 'SRM CARS contract') {
  const out = await PDFDocument.create()
  await addPictures(out, pages)
  out.setTitle(title); out.setAuthor('SRM CARS'); out.setProducer('SRM CARS')
  return { bytes: await out.save(), pages: out.getPageCount() }
}

/**
 * One PDF: the company's contract pages, then the filled and signed last page (JPEG from contractPage.js).
 * The contract pages come from a PDF template (templateBytes) or a filled-in Word template (wordPages: page pictures).
 */
export async function buildContract({ templateBytes, wordPages, pageJpeg, title }) {
  const out = await PDFDocument.create()
  if (wordPages?.length) await addPictures(out, wordPages)
  else if (templateBytes) {
    const src = await PDFDocument.load(templateBytes, { ignoreEncryption: true })
    ;(await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p))
  }
  const img = await embedImage(out, pageJpeg)
  out.addPage(A4).drawImage(img, { x: 0, y: 0, width: A4[0], height: A4[1] })
  out.setTitle(title); out.setAuthor('SRM CARS'); out.setProducer('SRM CARS'); out.setCreationDate(new Date())
  return out.save()
}
