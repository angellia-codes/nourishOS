import { usePwaStore, type BeforeInstallPromptEvent } from '@/store'

/** Outlet tablets keep the app open for days, so opening it isn't enough of a check. */
const UPDATE_CHECK_MS = 60 * 60 * 1000

let registration: ServiceWorkerRegistration | undefined

/** Call once at startup, before React renders: `beforeinstallprompt` can fire early and only once. */
export function initPwa() {
  window.addEventListener('online', () => usePwaStore.setState({ online: true }))
  window.addEventListener('offline', () => usePwaStore.setState({ online: false }))

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    usePwaStore.setState({ installPrompt: event as BeforeInstallPromptEvent })
  })
  window.addEventListener('appinstalled', () => usePwaStore.setState({ installPrompt: null }))

  // `npm run dev` builds no sw.js.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    void registerServiceWorker()
  }
}

async function registerServiceWorker() {
  try {
    registration = await navigator.serviceWorker.register('/sw.js')
  } catch (error) {
    // The app works without it, just not offline.
    console.error('Service worker registration failed:', error)
    return
  }

  const reg = registration
  // No active worker means this is the first install, not an update.
  const announce = () => {
    if (reg.waiting && reg.active) usePwaStore.setState({ updateReady: true })
  }
  announce()
  reg.addEventListener('updatefound', () => {
    reg.installing?.addEventListener('statechange', announce)
  })

  let lastCheck = Date.now()
  const check = () => {
    if (!navigator.onLine || Date.now() - lastCheck < UPDATE_CHECK_MS) return
    lastCheck = Date.now()
    reg.update().catch(() => {}) // Lost connection mid-check; the next one covers it.
  }
  setInterval(check, UPDATE_CHECK_MS)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check()
  })
}

/**
 * Activates the waiting version, then reloads this tab only. Other open tabs
 * keep their banner and any unsaved form until someone taps Update there.
 */
export function applyUpdate() {
  const waiting = registration?.waiting
  if (!waiting) {
    window.location.reload() // Another tab already activated it.
    return
  }
  waiting.addEventListener('statechange', () => {
    if (waiting.state === 'activated') window.location.reload()
  })
  waiting.postMessage({ type: 'SKIP_WAITING' })
}

export async function promptInstall() {
  const { installPrompt } = usePwaStore.getState()
  // The browser allows one prompt per event and sends a new event if it's dismissed.
  usePwaStore.setState({ installPrompt: null })
  await installPrompt?.prompt()
}
