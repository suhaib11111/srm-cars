// ID and licence photos: crop to the card frame, check they are sharp and bright enough, make them ~300 KB.
// Used by components/CardCamera.jsx (customers in the app and staff at the desk).

export const CARD_RATIO = 1.586 // ID-1 cards (national ID, driving licence): 85.6 × 54 mm
export const TARGET_BYTES = 300 * 1024

export const DOC_KINDS = ['id_front', 'id_back', 'licence_front', 'licence_back']
export const DOC_TITLE = { id_front: 'National ID', id_back: 'National ID', licence_front: 'Driving licence', licence_back: 'Driving licence' }
export const DOC_SIDE = { id_front: 'Front side', id_back: 'Back side', licence_front: 'Front side', licence_back: 'Back side' }

/** Where the frame sits on screen → the same piece of the camera picture (the video fills the box like object-fit: cover) */
export function cropVideo(video, box, frame) {
  const vw = video.videoWidth, vh = video.videoHeight
  const k = Math.max(box.width / vw, box.height / vh)
  const ox = (box.width - vw * k) / 2, oy = (box.height - vh * k) / 2
  const sx = Math.max(0, (frame.left - box.left - ox) / k)
  const sy = Math.max(0, (frame.top - box.top - oy) / k)
  const sw = Math.min(vw - sx, frame.width / k)
  const sh = Math.min(vh - sy, frame.height / k)
  const c = document.createElement('canvas')
  c.width = Math.round(sw); c.height = Math.round(sh)
  c.getContext('2d').drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height)
  return c
}

/** A chosen photo (camera blocked → the phone's own camera app) as a canvas, upright */
export async function fileToCanvas(file) {
  let img
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch {
    img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('This photo could not be opened. Try another one.')); i.src = URL.createObjectURL(file) })
  }
  const k = Math.min(1, 2400 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  return c
}

/**
 * Is the photo good enough to read? Looks at a small grey copy:
 *  - brightness: the average grey level (0–255)
 *  - sharpness: how much the edges change (variance of the Laplacian); blurry photos have soft edges
 * Returns { ok, problem: null | 'dark' | 'bright' | 'blurry' | 'small' }
 */
export function checkPhoto(canvas) {
  if (canvas.width < 500 || canvas.height < 300) return { ok: false, problem: 'small' }
  const w = 640, h = Math.round((canvas.height / canvas.width) * w)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(canvas, 0, 0, w, h)
  const px = ctx.getImageData(0, 0, w, h).data
  const g = new Float32Array(w * h)
  let sum = 0
  for (let i = 0, j = 0; i < px.length; i += 4, j++) { g[j] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; sum += g[j] }
  const mean = sum / g.length
  let n = 0, m = 0, m2 = 0
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const lap = g[i - w] + g[i + w] + g[i - 1] + g[i + 1] - 4 * g[i]
      n++; const d = lap - m; m += d / n; m2 += d * (lap - m)
    }
  }
  const sharp = m2 / n
  const problem = mean < 55 ? 'dark' : mean > 235 ? 'bright' : sharp < 60 ? 'blurry' : null
  return { ok: !problem, problem, mean: Math.round(mean), sharp: Math.round(sharp) }
}

export const PROBLEM_TEXT = {
  dark: 'Too dark. Turn on a light or move near a window, then retake.',
  bright: 'Too bright. Move away from direct light, then retake.',
  blurry: 'Too blurry. Hold the phone still and let it focus, then retake.',
  small: 'The card is too small. Move closer so it fills the frame.',
}

const toBlob = (c, q) => new Promise((ok) => c.toBlob(ok, 'image/jpeg', q))

/** JPEG of about 300 KB: 1600 px wide first (small print stays readable), lower quality before lower size */
export async function compressCard(canvas, target = TARGET_BYTES) {
  let c
  for (const width of [1600, 1400, 1200]) {
    const k = Math.min(1, width / canvas.width)
    c = document.createElement('canvas')
    c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k)
    const ctx = c.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(canvas, 0, 0, c.width, c.height)
    for (const q of [0.88, 0.8, 0.72, 0.64]) {
      const b = await toBlob(c, q)
      if (b && b.size <= target * 1.1) return b
    }
  }
  return toBlob(c, 0.55) // a very detailed picture: a little over the target is fine
}
