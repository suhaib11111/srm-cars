// Photos with data-fade start invisible and fade in once loaded (see global.css), so they never "pop" in.
// One listener for the whole page: load/error events don't bubble, but they can be caught on the way down.
const mark = (e) => { const el = e.target; if (el?.tagName === 'IMG' && el.hasAttribute('data-fade')) el.setAttribute('data-loaded', '') }
document.addEventListener('load', mark, true)
document.addEventListener('error', mark, true)
