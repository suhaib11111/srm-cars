// Phone notifications (Web Push). Works on Android (Chrome) and computers right away; on iPhone/iPad only after
// "Add to Home Screen" (Apple's rule), opened from the home-screen icon.
import api, { isDemo } from '../data/api'
import { asset, BASE } from './asset'

export const PUSH_PUBLIC_KEY = 'BPcuen5XE45GGrGo6RMNB7hT7MMmf17djcrnNgdvjoGxBa2kWmM7K5d813sTTI5GTNZ09NHRzgQ2CUgRF0djjB4'
const SCOPE = BASE + '/'

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** 'install' (iPhone: add to Home Screen first) | 'unsupported' | 'default' | 'granted' | 'denied' */
export function pushState() {
  if (typeof window === 'undefined') return 'unsupported'
  if (isIOS() && !isInstalled()) return 'install'
  if (!supported()) return 'unsupported'
  return Notification.permission
}

const register = () => navigator.serviceWorker.register(asset('/sw.js'), { scope: SCOPE })
const urlKey = (s) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  return Uint8Array.from(b, (c) => c.charCodeAt(0))
}

/** Is this phone subscribed right now? */
export async function pushIsOn() {
  if (pushState() !== 'granted') return false
  const reg = await navigator.serviceWorker.getRegistration(SCOPE)
  if (!reg) return false
  if (isDemo) return true
  return !!(await reg.pushManager.getSubscription())
}

/** Ask permission, subscribe and remember this phone for the signed-in customer */
export async function turnOnPush() {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') {
    throw new Error(perm === 'denied'
      ? 'Notifications are blocked for SRM CARS. Allow them in your phone settings, then try again.'
      : 'Tap Allow to get your reminders.')
  }
  const reg = await register()
  await navigator.serviceWorker.ready
  if (isDemo) return true
  const sub = (await reg.pushManager.getSubscription())
    || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlKey(PUSH_PUBLIC_KEY) }))
  await api.savePush(sub.toJSON())
  return true
}

export async function turnOffPush() {
  const reg = await navigator.serviceWorker.getRegistration(SCOPE)
  const sub = await reg?.pushManager.getSubscription()
  if (sub) { await api.deletePush(sub.endpoint).catch(() => {}); await sub.unsubscribe() }
  if (isDemo) await reg?.unregister()
}

/** A test notification (demo: shown by this phone itself) */
export async function testPush(title, body) {
  if (isDemo) {
    const reg = await register()
    await navigator.serviceWorker.ready
    return reg.showNotification(title, { body, icon: asset('/icon-192.png'), badge: asset('/badge-96.png'), tag: 'test', data: { url: new URL('notifications', reg.scope).href } })
  }
  const r = await api.pushTest()
  if (!r?.sent) throw new Error('No phone got it yet. Turn notifications off and on again, then retry.')
  return r
}

/** After signing in: keep this phone linked to the account that is using it (quietly) */
export async function syncPush() {
  try {
    if (isDemo || pushState() !== 'granted') return
    const reg = await navigator.serviceWorker.getRegistration(SCOPE)
    const sub = await reg?.pushManager.getSubscription()
    if (sub) await api.savePush(sub.toJSON())
  } catch { /* offline or the database update is not there yet */ }
}
