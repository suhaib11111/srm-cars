// Staff accounts see only what is needed to rent out a car: Cars, New rental, Verifications, Contracts.
// Every other section (Dashboard, Returns, Calendar, bookings, Customers, sales, the car menu, Staff & roles…)
// is in the owner part: only the owner, signed in with their own account.
import { createContext, useContext } from 'react'
import { useApp } from '../../state/App'

const OwnerCtx = createContext({ owner: false })

export function OwnerProvider({ children }) {
  const { profile } = useApp()
  return <OwnerCtx.Provider value={{ owner: profile?.role === 'owner' }}>{children}</OwnerCtx.Provider>
}

export const useOwner = () => useContext(OwnerCtx)
