import { auth, vapidKey } from '@/services/firebase'
import { getDeviceToken, registerPushDevice, unregisterPushDevice } from '@/services/shared/pushService'
import { usePwaStore } from '@/store'
import type { Lang } from './i18n'

const STORAGE_KEY = 'nourishos-push'
/** Google's advice for keeping a device's address fresh. */
const REFRESH_MS = 7 * 24 * 60 * 60 * 1000
/** Signing out must not wait on a slow connection. */
const UNLINK_TIMEOUT_MS = 3000

/**
 * Who turned push on in this browser. `token` is set while the device is linked;
 * after a sign-out only `uid` stays, so the same person is linked again when
 * they return and anyone else on a shared tablet is not.
 */
interface Link {
  uid: string
  token?: string
  lang?: Lang
  at?: number
}

function readLink(): Link | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Link | null
  } catch {
    return null
  }
}

function writeLink(link: Link | null) {
  if (link) localStorage.setItem(STORAGE_KEY, JSON.stringify(link))
  else localStorage.removeItem(STORAGE_KEY)
}

const setPush = (push: ReturnType<typeof usePwaStore.getState>['push']) => usePwaStore.setState({ push })

/** What this browser allows, before looking at who is signed in. */
function browserState(): 'unavailable' | 'needsInstall' | 'blocked' | 'off' {
  // `npm run dev` has no service worker, and without a key there is nothing to subscribe to.
  if (!import.meta.env.PROD || !vapidKey || !('serviceWorker' in navigator)) return 'unavailable'
  if (!('PushManager' in window) || !('Notification' in window)) {
    // iPhones offer push only to an app opened from the Home Screen. iPads call themselves Macs.
    const isIos =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
    return isIos ? 'needsInstall' : 'unavailable'
  }
  return Notification.permission === 'denied' ? 'blocked' : 'off'
}

async function link(uid: string, lang: Lang, confirm: boolean) {
  const token = await getDeviceToken(await navigator.serviceWorker.ready)
  await registerPushDevice({ token, lang, confirm })
  if (auth.currentUser?.uid !== uid) {
    // Signed out while this was running.
    await unlinkBrowser()
    return
  }
  writeLink({ uid, token, lang, at: Date.now() })
  setPush('on')
}

/** Called when someone is signed in, and again when they switch language. */
export async function syncPush(uid: string, lang: Lang) {
  const state = browserState()
  const saved = readLink()
  if (state !== 'off' || saved?.uid !== uid || Notification.permission !== 'granted') {
    setPush(state)
    return
  }

  const current = saved.token && saved.lang === lang && Date.now() - (saved.at ?? 0) < REFRESH_MS
  if (current) {
    const registration = await navigator.serviceWorker.getRegistration()
    if (await registration?.pushManager.getSubscription()) {
      setPush('on')
      return
    }
  }
  try {
    await link(uid, lang, false)
  } catch (error) {
    // Offline, usually. A linked device still gets its alerts; the next start tries again.
    console.error('Push refresh failed:', error)
    setPush(saved.token ? 'on' : 'off')
  }
}

/** Must run from a tap: browsers ignore a permission request that doesn't. Throws if linking fails. */
export async function turnOnPush(uid: string, lang: Lang) {
  if ((await Notification.requestPermission()) !== 'granted') {
    setPush(browserState())
    return
  }
  await link(uid, lang, true)
}

export async function turnOffPush() {
  await unlinkPush()
  writeLink(null)
  setPush(browserState())
}

/**
 * Stops alerts reaching this device. Call it before signing out, while the
 * server still knows who is asking. Never throws.
 */
export async function unlinkPush() {
  const token = readLink()?.token
  // First, because it works offline: the browser drops its own subscription.
  await unlinkBrowser()
  if (!token) return
  await Promise.race([
    unregisterPushDevice(token).catch(() => {}), // The server drops a dead device on its next send.
    new Promise((resolve) => setTimeout(resolve, UNLINK_TIMEOUT_MS)),
  ])
}

/** The part that needs no session, for when a session ends without a sign-out (a disabled account). */
export async function unlinkBrowser() {
  try {
    const saved = readLink()
    if (saved) writeLink({ uid: saved.uid })
    if (!('serviceWorker' in navigator)) return
    const registration = await navigator.serviceWorker.getRegistration()
    const subscription = await registration?.pushManager?.getSubscription()
    await subscription?.unsubscribe()
  } catch (error) {
    console.error('Push unsubscribe failed:', error)
  }
}
