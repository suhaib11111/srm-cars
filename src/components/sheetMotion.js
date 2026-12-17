// How bottom sheets move: from the bottom with a spring on phones (drag down to close), a soft zoom on wide screens.
import { DUR, EASE, SPRING } from '../lib/motion'

export const backdrop = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: DUR.base, ease: EASE.enter } },
  exit: { opacity: 0, transition: { duration: DUR.base, ease: EASE.exit } },
}

export function panel(wide, onClose) {
  if (wide) {
    return {
      initial: { opacity: 0, scale: 0.96, y: 10 },
      animate: { opacity: 1, scale: 1, y: 0, transition: { duration: DUR.base, ease: EASE.enter } },
      exit: { opacity: 0, scale: 0.97, transition: { duration: DUR.fast, ease: EASE.exit } },
    }
  }
  return {
    initial: { y: '100%' },
    animate: { y: 0, transition: SPRING },
    exit: { y: '100%', transition: { duration: DUR.base, ease: EASE.exit } },
    drag: 'y',
    dragConstraints: { top: 0, bottom: 0 },
    dragElastic: { top: 0, bottom: 0.8 },
    dragTransition: { bounceStiffness: 400, bounceDamping: 35 },
    onDragEnd: (_, info) => { if (info.offset.y > 90 || info.velocity.y > 500) onClose() },
  }
}
