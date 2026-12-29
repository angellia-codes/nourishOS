import { create } from 'zustand'

/** Chromium only. Safari and Firefox never fire it, so `installPrompt` stays null there. */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
}

interface PwaState {
  online: boolean
  /** A newer build is downloaded and waiting for the user to accept it. */
  updateReady: boolean
  installPrompt: BeforeInstallPromptEvent | null
  /** Push notifications on this device. `needsInstall` is an iPhone or iPad outside the installed app. */
  push: 'unavailable' | 'needsInstall' | 'blocked' | 'off' | 'on'
}

/** Written only by src/lib/pwa.ts and src/lib/push.ts (`push`). */
export const usePwaStore = create<PwaState>(() => ({
  online: navigator.onLine,
  updateReady: false,
  installPrompt: null,
  push: 'unavailable',
}))
