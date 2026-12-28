import { LogOut, Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui'
import { S } from '@/constants/strings'
import { useAuth } from '@/hooks'
import { t, useLang } from '@/lib/i18n'
import { useThemeStore } from '@/store'

/**
 * Theme and sign-out. In the header from `sm` up and in the nav drawer below
 * it: five 48px buttons don't fit beside the logo on a phone, and the overflow
 * widened the whole page and pushed the drawer's bottom edge off screen.
 */
export function AccountActions() {
  const lang = useLang()
  const { signOut } = useAuth()
  const theme = useThemeStore((s) => s.theme)
  const setTheme = useThemeStore((s) => s.setTheme)
  const isDark =
    theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setTheme(isDark ? 'light' : 'dark')}
        aria-label={t(isDark ? S.toLight : S.toDark, lang)}
      >
        {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
      </Button>
      <Button type="button" variant="ghost" size="icon" onClick={() => void signOut()} aria-label={t(S.signOut, lang)}>
        <LogOut className="h-4 w-4" aria-hidden="true" />
      </Button>
    </>
  )
}
