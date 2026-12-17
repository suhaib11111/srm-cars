import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { syncPush } from '../lib/push'
import api from '../data/api'
import { useI18n } from '../i18n/I18n'

const Ctx = createContext(null)
const DRAFT = 'srm-draft'

export const STAFF_ROLES = ['driver', 'staff', 'manager', 'owner']
export const MANAGER_ROLES = ['manager', 'owner']

export function AppProvider({ children }) {
  const { lang } = useI18n()
  const [session, setSession] = useState(undefined) // undefined = still checking
  const [profile, setProfile] = useState(null)
  const [saved, setSavedIds] = useState([])
  const [draft, setDraftState] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(DRAFT) || 'null') || {} } catch { return {} }
  })

  const loadProfile = useCallback(async () => {
    const p = await api.getProfile().catch(() => null)
    setProfile(p)
    // The language picked on this device wins; the account just remembers it (for WhatsApp messages in that language)
    if (p && p.language !== lang) api.updateProfile({ language: lang }).then((x) => x && setProfile(x)).catch(() => {})
    api.savedIds().then(setSavedIds).catch(() => {})
    return p
  }, [lang])

  useEffect(() => {
    let alive = true
    api.getSession().then((s) => { if (alive) setSession(s || null) })
    const off = api.onAuthChange((s) => setSession(s || null))
    return () => { alive = false; off?.() }
  }, [])

  useEffect(() => {
    if (session?.user) { loadProfile(); syncPush() }
    else if (session === null) { setProfile(null); setSavedIds([]) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.id])

  // Keep the chosen language on the account too
  useEffect(() => {
    if (profile && profile.language !== lang) {
      api.updateProfile({ language: lang }).then((p) => p && setProfile(p)).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang])

  const toggleSaved = useCallback(async (carId) => {
    const on = !saved.includes(carId)
    setSavedIds((s) => (on ? [...s, carId] : s.filter((x) => x !== carId)))
    try { await api.setSaved(carId, on) } catch { setSavedIds((s) => (on ? s.filter((x) => x !== carId) : [...s, carId])) }
  }, [saved])

  const setDraft = useCallback((patch) => {
    setDraftState((d) => {
      const next = patch === null ? {} : { ...d, ...(typeof patch === 'function' ? patch(d) : patch) }
      try { sessionStorage.setItem(DRAFT, JSON.stringify(next)) } catch { /* ignore */ }
      return next
    })
  }, [])

  const value = useMemo(() => ({
    session, user: session?.user || null, profile, setProfile, reloadProfile: loadProfile,
    role: profile?.role || 'customer',
    isStaff: STAFF_ROLES.includes(profile?.role), isManager: MANAGER_ROLES.includes(profile?.role),
    saved, toggleSaved, draft, setDraft,
  }), [session, profile, loadProfile, saved, toggleSaved, draft, setDraft])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useApp = () => useContext(Ctx)

/** Load data for a screen: const { data, loading, error, reload } = useLoad(() => api.getCar(id), [id])
 *  every: also refresh quietly every so many ms while the page is on screen, and when someone comes back to it */
// keep: a name to remember the last answer by (e.g. 'cars'). Coming back to that screen then shows it at once
// (no loading boxes, nothing jumps) while a fresh copy loads quietly.
const remembered = new Map()
export function useLoad(fn, deps = [], every = 0, keep = '') {
  const key = keep && keep + JSON.stringify(deps)
  const [state, setState] = useState(() => ({ data: key ? remembered.get(key) : undefined, loading: true, error: null }))
  const [n, setN] = useState(0)
  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, data: key && remembered.has(key) ? remembered.get(key) : s.data, loading: true, error: null }))
    Promise.resolve().then(fn).then(
      (data) => { if (key) remembered.set(key, data); if (alive) setState({ data, loading: false, error: null }) },
      (error) => alive && setState({ data: undefined, loading: false, error }),
    )
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n])
  useEffect(() => {
    if (!every) return
    let alive = true
    // a failed quiet refresh keeps what is on screen; the next one tries again
    const tick = () => { if (!document.hidden) Promise.resolve().then(fn).then((data) => { if (key) remembered.set(key, data); if (alive) setState({ data, loading: false, error: null }) }, () => {}) }
    const id = setInterval(tick, every)
    document.addEventListener('visibilitychange', tick)
    return () => { alive = false; clearInterval(id); document.removeEventListener('visibilitychange', tick) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n, every])
  return { ...state, reload: () => setN((x) => x + 1) }
}
