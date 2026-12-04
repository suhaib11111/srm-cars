// Pages of a PDF as pictures (pdf.js), for the previews on the Contracts page.
// pdf.js is loaded only when a preview is needed. The legacy build also runs on older iPads.
let lib = null
function pdfjs() {
  if (!lib) {
    lib = Promise.all([import('pdfjs-dist/legacy/build/pdf.min.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')])
      .then(([m, w]) => { m.GlobalWorkerOptions.workerSrc = w.default; return m })
      .catch((e) => { lib = null; throw e })
  }
  return lib
}
const toBytes = async (x) => new Uint8Array(x instanceof Blob ? await x.arrayBuffer() : x)

const docs = new Map()
/** key: the file's path; load: () => Blob | ArrayBuffer. Each file is opened once. */
export function openPdf(key, load) {
  if (!docs.has(key)) {
    const p = Promise.all([pdfjs(), Promise.resolve().then(load).then(toBytes)])
      .then(([m, data]) => m.getDocument({ data, isEvalSupported: false }).promise)
    p.catch(() => docs.delete(key))
    docs.set(key, p)
  }
  return docs.get(key)
}

export const pdfPages = async (key, load) => (await openPdf(key, load)).numPages

const pics = new Map()
/** Page n (from 1) as a picture `width` CSS pixels wide, sharp on retina screens */
export function pageImage(key, load, n, width) {
  const id = `${key}|${n}|${width}`
  if (!pics.has(id)) {
    const p = openPdf(key, load).then(async (doc) => {
      const page = await doc.getPage(Math.min(n, doc.numPages))
      const scale = (width * Math.min(2, window.devicePixelRatio || 1)) / page.getViewport({ scale: 1 }).width
      const vp = page.getViewport({ scale })
      const c = document.createElement('canvas')
      c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height)
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
      await page.render({ canvasContext: ctx, viewport: vp }).promise
      return c.toDataURL('image/jpeg', 0.88)
    })
    p.catch(() => pics.delete(id))
    pics.set(id, p)
  }
  return pics.get(id)
}

/** How many pages a chosen file adds (a photo is one page) */
export async function countPages(file) {
  if (file.type !== 'application/pdf') return 1
  const m = await pdfjs()
  const doc = await m.getDocument({ data: await toBytes(file), isEvalSupported: false }).promise
  const n = doc.numPages
  doc.destroy()
  return n
}
