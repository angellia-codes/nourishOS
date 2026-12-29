import { callFunction } from '@/services/api'
import { firebaseApp, vapidKey } from '@/services/firebase'
import type { Lang } from '@/lib/i18n'

/**
 * Push devices (notifications.md §6 Phase 2). The state and rules around these
 * calls are in src/lib/push.ts.
 */

/** Subscribes this browser and returns the address Firebase Cloud Messaging sends to. */
export async function getDeviceToken(registration: ServiceWorkerRegistration): Promise<string> {
  // Loaded on demand: most sessions never turn push on.
  const { getMessaging, getToken } = await import('firebase/messaging')
  return getToken(getMessaging(firebaseApp), { vapidKey, serviceWorkerRegistration: registration })
}

export function registerPushDevice(input: { token: string; lang: Lang; confirm: boolean }): Promise<void> {
  return callFunction('registerPushDevice', input)
}

export function unregisterPushDevice(token: string): Promise<void> {
  return callFunction('unregisterPushDevice', { token })
}
