// Return reminders: from 7 days before the return time, every 3 hours, until the car is back.
// - customers with the app get them in the app (Notifications + a dot on the bell)
// - walk-in customers get a WhatsApp message that staff send from the staff desk with one tap
import { translateIn } from '../i18n/I18n'
import { waLink } from './config'
import { DAY } from './pricing'

export const REMIND_WINDOW = 7 * DAY
export const NOTES_SEEN = 'srm-notes-seen' // when the customer last opened Notifications
export const REMIND_EVERY = 3 * 3600e3

/** Is this rental inside the reminder window (a week or less before it is due, or late)? */
export const inReminderWindow = (b, now = Date.now()) => b.status === 'active' && now >= new Date(b.endsAt).getTime() - REMIND_WINDOW

/** The latest 3-hour reminder moment that has passed (in-app reminders), or null */
export function lastReminderSlot(b, now = Date.now()) {
  if (!inReminderWindow(b, now)) return null
  const from = new Date(b.endsAt).getTime() - REMIND_WINDOW
  return new Date(from + Math.floor((now - from) / REMIND_EVERY) * REMIND_EVERY)
}

/** Staff: is a WhatsApp reminder due now? And when is the next one? */
export function staffReminder(b, now = Date.now()) {
  // customers with the app get them in the app automatically; WhatsApp is optional for them
  if (b.hasApp && inReminderWindow(b, now)) return { due: false, auto: true, next: lastReminderSlot(b, now) }
  if (!inReminderWindow(b, now)) return { due: false, next: new Date(new Date(b.endsAt).getTime() - REMIND_WINDOW) }
  const last = b.remindedAt ? new Date(b.remindedAt).getTime() : 0
  const next = last + REMIND_EVERY
  return { due: now >= next, next: new Date(Math.max(next, now)) }
}

/** Phone numbers typed as 0750…, 750… or +964 750… → 964750… for WhatsApp */
export function waNumber(phone = '') {
  let d = String(phone).replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('0')) d = '964' + d.slice(1)
  else if (d.length === 10 && d.startsWith('7')) d = '964' + d
  return d
}

/** WhatsApp link with the reminder written in the customer's language */
export function reminderLink(b) {
  const { t, dayTime } = translateIn(b.customer?.lang || 'ku')
  const late = Date.now() > new Date(b.endsAt).getTime()
  const name = (b.customer?.name || '').split(' ')[0]
  const text = late
    ? t('Hello {name}, the {car} was due back at {time}. Please bring it back or call us. – SRM CARS', { name, car: b.car?.model || b.car?.name || '', time: dayTime(b.endsAt) })
    : t('Hello {name}, a reminder from SRM CARS: please return the {car} by {time}. Need more days? Reply here.', { name, car: b.car?.model || b.car?.name || '', time: dayTime(b.endsAt) })
  return waLink(text, waNumber(b.customer?.phone))
}

/** Customer app: is there a reminder the customer has not seen yet? (dot on the bell) */
export function unseenReminder(bookings = [], now = Date.now()) {
  let seen = 0
  try { seen = +localStorage.getItem(NOTES_SEEN) || 0 } catch { /* private mode */ }
  return bookings.some((b) => { const slot = lastReminderSlot(b, now); return slot && slot.getTime() > seen })
}
