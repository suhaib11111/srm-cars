import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import ku from './strings/ku'
import ar from './strings/ar'
import tr from './strings/tr'
import fa from './strings/fa'
import de from './strings/de'
import fr from './strings/fr'

export const LANGUAGES = [
  { code: 'en', native: 'English', en: 'English', dir: 'ltr', locale: 'en-GB' },
  { code: 'ku', native: 'کوردی', en: 'Kurdish', dir: 'rtl', locale: 'ckb-IQ' },
  { code: 'ar', native: 'العربية', en: 'Arabic', dir: 'rtl', locale: 'ar-IQ' },
  { code: 'tr', native: 'Türkçe', en: 'Turkish', dir: 'ltr', locale: 'tr-TR' },
  { code: 'fa', native: 'فارسی', en: 'Persian', dir: 'rtl', locale: 'fa-IR' },
  { code: 'de', native: 'Deutsch', en: 'German', dir: 'ltr', locale: 'de-DE' },
  { code: 'fr', native: 'Français', en: 'French', dir: 'ltr', locale: 'fr-FR' },
]
const DICT = { ku, ar, tr, fa, de, fr }
const KEY = 'srm-lang'

// Gregorian calendar and 0-9 digits in every language (so prices and dates read the same for staff and customers)
function intlLocale(locale) {
  let base = locale
  try { if (!Intl.DateTimeFormat.supportedLocalesOf([locale]).length) base = 'ar-IQ' } catch { base = 'en-GB' }
  return `${base}-u-ca-gregory-nu-latn`
}

// Many phones have no Kurdish dates (they would show Arabic month names), so the names live here
const KU_MONTHS = ['کانوونی دووەم', 'شوبات', 'ئازار', 'نیسان', 'ئایار', 'حوزەیران', 'تەمووز', 'ئاب', 'ئەیلوول', 'تشرینی یەکەم', 'تشرینی دووەم', 'کانوونی یەکەم']
const KU_DAYS = ['یەکشەممە', 'دووشەممە', 'سێشەممە', 'چوارشەممە', 'پێنجشەممە', 'هەینی', 'شەممە']
const two = (n) => String(n).padStart(2, '0')
function kuDate(date, o = {}) {
  const d = new Date(date)
  const month = o.month && (o.month === 'narrow' ? String(d.getMonth() + 1) : KU_MONTHS[d.getMonth()])
  const dayMonth = o.day && month ? `${d.getDate()}ی ${month}` : month || (o.day ? String(d.getDate()) : '')
  const words = [o.weekday && (o.weekday === 'narrow' ? KU_DAYS[d.getDay()][0] : KU_DAYS[d.getDay()]), dayMonth, o.year && String(d.getFullYear())].filter(Boolean).join(' ')
  return [words, o.hour && `${two(d.getHours())}:${two(d.getMinutes())}`].filter(Boolean).join('، ')
}

/** Arabic: يوم واحد / يومان / 3 أيام / 11 يومًا / 100 يوم. The table holds the five forms split by | */
function arForm(s, n) {
  const forms = s.split('|')
  if (forms.length < 5) return s
  const r = n % 100
  return forms[n === 1 ? 0 : n === 2 ? 1 : r >= 3 && r <= 10 ? 2 : r >= 11 ? 3 : 4]
}

function translator(code) {
  const info = LANGUAGES.find((l) => l.code === code) || LANGUAGES[0]
  const dict = DICT[info.code] || {}
  const loc = intlLocale(info.locale)
  const t = (key, vars) => {
    let s = dict[key] ?? key
    if (info.code === 'ar' && vars && 'n' in vars) s = arForm(s, Number(vars.n))
    if (vars) for (const k in vars) s = s.split(`{${k}}`).join(vars[k])
    return s
  }
  const fmt = (date, opts) => (info.code === 'ku' ? kuDate(date, opts) : new Intl.DateTimeFormat(loc, opts).format(new Date(date)))
  return {
    info, t, fmt,
    // "Fri 4 Dec"
    day: (d) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }),
    // "Fri 4 Dec, 10:00"
    dayTime: (d) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }),
    time: (d) => fmt(d, { hour: '2-digit', minute: '2-digit', hour12: false }),
    monthYear: (d) => fmt(d, { month: 'long', year: 'numeric' }),
  }
}

const I18nContext = createContext(null)

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try { const s = localStorage.getItem(KEY); if (LANGUAGES.some((l) => l.code === s)) return s } catch { /* private mode */ }
    return 'en'
  })
  const info = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0]

  useEffect(() => {
    document.documentElement.lang = info.code === 'ku' ? 'ckb' : info.code
    document.documentElement.dir = info.dir
  }, [info])

  const setLang = useCallback((code) => {
    setLangState(code)
    try { localStorage.setItem(KEY, code) } catch { /* ignore */ }
  }, [])

  const value = useMemo(() => ({
    ...translator(lang), lang, setLang, dir: info.dir, rtl: info.dir === 'rtl',
    money: (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US'),
    to: info.dir === 'rtl' ? '←' : '→', // between two dates: Fri 4 Dec → Mon 7 Dec
    num: (n) => (Number(n) || 0).toLocaleString('en-US'),
  }), [lang, info, setLang])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export const useI18n = () => useContext(I18nContext)

/** Words and dates in a language other than the screen's – e.g. a WhatsApp message in the customer's language. */
export const translateIn = (code) => translator(code)
