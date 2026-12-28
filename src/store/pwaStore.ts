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
}

/** Written only by src/lib/pwa.ts. */
export const usePwaStore = create<PwaState>(() => ({
  online: navigator.onLine,
  updateReady: false,
  installPrompt: null,
}))
