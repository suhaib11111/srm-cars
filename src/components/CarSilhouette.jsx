import { useId } from 'react'

/** Stand-in car drawing until real photos come from Supabase. */
export default function CarSilhouette({ className }) {
  const id = useId()
  return (
    <svg viewBox="0 0 320 120" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e4e8ee" />
          <stop offset=".55" stopColor="#8b929c" />
          <stop offset="1" stopColor="#30353d" />
        </linearGradient>
      </defs>
      <path d="M18 88c0-12 6-20 22-23l52-8 34-24c8-6 18-9 30-9h54c14 0 24 4 33 12l26 22 30 6c12 3 19 10 19 22v6H18z" fill={`url(#${id})`} />
      <path d="M104 56l26-19c6-4 12-6 20-6h22v25zM180 31h30c10 0 17 3 23 9l17 16h-70z" fill="#161a20" />
      <circle cx="84" cy="92" r="19" fill="#0a0d14" />
      <circle cx="84" cy="92" r="9" fill="#9aa1ab" />
      <circle cx="244" cy="92" r="19" fill="#0a0d14" />
      <circle cx="244" cy="92" r="9" fill="#9aa1ab" />
      <rect x="286" y="72" width="16" height="5" rx="2" fill="#f3f5f9" />
      <rect x="20" y="74" width="12" height="5" rx="2" fill="#e5767a" />
    </svg>
  )
}
