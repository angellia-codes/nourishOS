import { RefreshCw, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui'
import { S } from '@/constants/strings'
import { t, useLang } from '@/lib/i18n'
import { applyUpdate } from '@/lib/pwa'
import { usePwaStore } from '@/store'

/**
 * Offline notice and "new version" prompt, above the header. Offline wins:
 * there is no queue for writes yet (design system §4.4 `QueueBanner`), so the
 * notice has to say plainly that saving won't work.
 */
export function ConnectionBanner() {
  const lang = useLang()
  const online = usePwaStore((s) => s.online)
  const updateReady = usePwaStore((s) => s.updateReady)

  if (!online) {
    return (
      <div
        role="status"
        className="flex shrink-0 items-center justify-center gap-2 bg-status-pending px-4 py-2 text-sm text-status-pending-foreground"
      >
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <p>{t(S.offline, lang)}</p>
      </div>
    )
  }

  if (updateReady) {
    return (
      <div
        role="status"
        className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-2 border-b border-border bg-surface px-4 py-2 text-sm text-foreground"
      >
        <p>{t(S.updateReady, lang)}</p>
        <Button size="sm" onClick={applyUpdate}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {t(S.updateNow, lang)}
        </Button>
      </div>
    )
  }

  return null
}
