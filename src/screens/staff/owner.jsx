// Owner tools on the staff page: open for manager/owner accounts, or for the office (staff) account
// after the owner password is typed (the database checks it and opens them for 4 hours – see schema-6.sql).
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import api from '../../data/api'
import { MANAGER_ROLES, useApp } from '../../state/App'

const OwnerCtx = createContext({ owner: false })

export function OwnerProvider({ children }) {
  const { profile } = useApp()
  const [status, setStatus] = useState({ hasPassword: false, until: null })
  const refresh = useCallback(() => api.ownerStatus().then(setStatus).catch(() => {}), [])
  useEffect(() => { refresh() }, [refresh, profile?.id])
  // close the owner tools again when the 4 hours are over
  useEffect(() => {
    if (!status.until) return undefined
    const id = setTimeout(refresh, Math.max(1000, new Date(status.until) - Date.now() + 1000))
    return () => clearTimeout(id)
  }, [status.until, refresh])

  const byRole = MANAGER_ROLES.includes(profile?.role)
  const unlocked = !!status.until && new Date(status.until) > new Date()
  const value = {
    owner: byRole || unlocked,         // owner tools visible
    byRole,                            // signed in as a manager / the owner
    ownerAccount: profile?.role === 'owner',
    unlocked, until: status.until, hasPassword: status.hasPassword, missing: !!status.missing,
    unlock: async (password) => { const until = await api.ownerUnlock(password); setStatus((x) => ({ ...x, until })) },
    lock: async () => { await api.ownerLock(); setStatus((x) => ({ ...x, until: null })) },
    setPassword: async (next, old) => { await api.setOwnerPassword(next, old); setStatus((x) => ({ ...x, hasPassword: true })) },
  }
  return <OwnerCtx.Provider value={value}>{children}</OwnerCtx.Provider>
}

export const useOwner = () => useContext(OwnerCtx)
