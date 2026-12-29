import { Link } from 'react-router-dom'
import { Menu } from 'lucide-react'
import { Button } from '@/components/ui'
import { AccountActions } from './AccountActions'
import { SearchBar } from './SearchBar'
import { NotificationBell } from './NotificationBell'
import { ChatBell } from './ChatBell'
import { useAuth } from '@/hooks'
import { useLanguageStore, useUIStore } from '@/store'
import { ROUTES } from '@/constants'
import { S } from '@/constants/strings'
import { t, tx, useLang } from '@/lib/i18n'

export function Header() {
  useLang()
  const { profile } = useAuth()
  const toggleMobileNav = useUIStore((s) => s.toggleMobileNav)
  const lang = useLanguageStore((s) => s.lang)
  const setLang = useLanguageStore((s) => s.setLang)

  return (
    <header className="flex h-[72px] shrink-0 items-center justify-between gap-4 border-b border-border bg-surface px-4 md:px-6">
      <div className="flex shrink-0 items-center gap-2">
        {/* The sidebar is the only nav on mobile now, so it needs a way in. */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={toggleMobileNav}
          aria-label={t(S.openNav, lang)}
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </Button>
        <Link
          to={ROUTES.DASHBOARD}
          aria-label={t(S.goHome, lang)}
          className="flex h-12 items-center rounded-md font-display text-lg font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {tx('NourishOS')}
        </Link>
      </div>

      <SearchBar />

      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="font-mono text-xs font-semibold"
          onClick={() => setLang(lang === 'en' ? 'id' : 'en')}
          aria-label={t(S.toOtherLang, lang)}
          title={t(S.toOtherLang, lang)}
        >
          {lang.toUpperCase()}
        </Button>

        <ChatBell />
        <NotificationBell />

        <div className="mx-1 hidden text-right sm:block">
          <p className="text-sm font-medium leading-tight text-foreground">{profile?.displayName}</p>
          <p className="text-xs leading-tight text-muted-foreground">{profile?.roleId}</p>
        </div>

        <div className="hidden items-center gap-2 sm:flex">
          <AccountActions />
        </div>
      </div>
    </header>
  )
}
