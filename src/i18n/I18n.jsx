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

  const value = useMemo(() => {
    const dict = DICT[lang] || {}
    const loc = intlLocale(info.locale)
    const t = (key, vars) => {
      let s = dict[key] ?? key
      if (vars) for (const k in vars) s = s.split(`{${k}}`).join(vars[k])
      return s
    }
    const fmt = (date, opts) => new Intl.DateTimeFormat(loc, opts).format(new Date(date))
    return {
      lang, setLang, t, dir: info.dir, rtl: info.dir === 'rtl', info,
      // "Fri 4 Dec"
      day: (d) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }),
      // "Fri 4 Dec, 10:00"
      dayTime: (d) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }),
      time: (d) => fmt(d, { hour: '2-digit', minute: '2-digit', hour12: false }),
      monthYear: (d) => fmt(d, { month: 'long', year: 'numeric' }),
      fmt,
      money: (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US'),
      num: (n) => (Number(n) || 0).toLocaleString('en-US'),
    }
  }, [lang, info, setLang])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export const useI18n = () => useContext(I18nContext)

/** Words and dates in a language other than the screen's – e.g. a WhatsApp message in the customer's language. */
export function translateIn(code) {
  const info = LANGUAGES.find((l) => l.code === code) || LANGUAGES[0]
  const dict = DICT[info.code] || {}
  const loc = intlLocale(info.locale)
  return {
    t: (key, vars) => {
      let s = dict[key] ?? key
      if (vars) for (const k in vars) s = s.split(`{${k}}`).join(vars[k])
      return s
    },
    dayTime: (d) => new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(d)),
  }
}
