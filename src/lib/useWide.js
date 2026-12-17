import { useEffect, useState } from 'react'

/** true on iPads and laptops (≥ 700px): sheets open as a box in the middle there, from the bottom on phones */
export default function useWide(query = '(min-width: 700px)') {
  const [wide, setWide] = useState(() => typeof matchMedia === 'function' && matchMedia(query).matches)
  useEffect(() => {
    const mq = matchMedia(query)
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return wide
}
