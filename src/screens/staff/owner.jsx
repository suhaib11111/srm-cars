// Who sees the owner sections on the staff page (Dashboard, Monthly sales, All bookings, Calendar,
// Customer accounts, Staff & roles, Extras & reviews): only the owner, signed in with their own account.
// Staff accounts see the office sections only: Cars, New rental, Returns, Customers, App bookings, Edit the car menu.
import { createContext, useContext } from 'react'
import { useApp } from '../../state/App'

const OwnerCtx = createContext({ owner: false })

export function OwnerProvider({ children }) {
  const { profile } = useApp()
  return <OwnerCtx.Provider value={{ owner: profile?.role === 'owner' }}>{children}</OwnerCtx.Provider>
}

export const useOwner = () => useContext(OwnerCtx)
