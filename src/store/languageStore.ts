import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { loadDictionary } from '@/i18n/load'
import type { Lang } from '@/lib/i18n'

interface LanguageState {
  lang: Lang
  setLang: (lang: Lang) => Promise<void>
}

/**
 * EN/ID UI language (HR_OPERATIONS.md §16.4 "Full bilingual UI"). Persisted
 * per browser only, like the theme — there is no profile field for it.
 */
export const useLanguageStore = create<LanguageState>()(
  persist(
    (set) => ({
      lang: 'en',
      setLang: async (lang) => {
        // Before the switch, so no page renders in Indonesian without its words.
        if (lang === 'id') await loadDictionary()
        set({ lang })
      },
    }),
    { name: 'nourishos-lang' },
  ),
)
