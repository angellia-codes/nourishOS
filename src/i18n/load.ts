import { setDictionary } from '@/lib/i18n'

let loaded = false

/**
 * Loads the Indonesian dictionary, a separate chunk so it does not slow the first
 * English render. Never rejects: without it the pages stay in English.
 */
export async function loadDictionary(): Promise<void> {
  if (loaded) return
  try {
    const { pages, messages, errors } = await import('./id')
    setDictionary(pages, messages, errors)
    loaded = true
  } catch (error) {
    console.error('Indonesian dictionary failed to load:', error)
  }
}
