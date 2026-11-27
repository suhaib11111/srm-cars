import { NavLink } from 'react-router-dom'
import { CalendarDays, House, Search, UserRound } from 'lucide-react'
import styles from './GlassNavbar.module.css'

export const DEFAULT_TABS = [
  { to: '/home', label: 'Home', icon: House },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/bookings', label: 'Bookings', icon: CalendarDays },
  { to: '/profile', label: 'Profile', icon: UserRound },
]

/**
 * Floating glass bar at the bottom. The tab for the current screen
 * grows into a lime pill with its icon and name.
 *   tabs: [{ to, label, icon }] – defaults to Home, Search, Bookings, Profile
 */
export default function GlassNavbar({ tabs = DEFAULT_TABS, label = 'Main' }) {
  return (
    <nav aria-label={label} className={`${styles.nav} dark-zone`}>
      {tabs.map(({ to, label: name, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => (isActive ? `${styles.tab} ${styles.active}` : styles.tab)}
        >
          <Icon aria-hidden="true" />
          <span className={styles.label}>{name}</span>
        </NavLink>
      ))}
    </nav>
  )
}
