import { Lock, RotateCw, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui'
import { t, useLang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { LoadFailure } from '@/hooks'
import { EmptyState } from './EmptyState'

interface LoadErrorProps {
  failure: LoadFailure
  onRetry: () => void
  /** Who can see this, when the page knows. Shown only for a permission failure. */
  deniedText?: string
  /** Set when this is the whole page rather than the body of one, e.g. `max-w-3xl`. */
  className?: string
}

/**
 * A read that failed, said out loud (design system §4.7: what happened and what
 * to do). Never render a failed read as an empty list — "No records yet" is a
 * claim about the data, and nothing was read.
 */
export function LoadError({ failure, onRetry, deniedText, className }: LoadErrorProps) {
  const lang = useLang()
  const denied = failure === 'denied'

  return (
    <div role="alert" className={cn('mx-auto w-full', className)}>
      {denied ? (
        <EmptyState
          icon={<Lock className="h-8 w-8" aria-hidden="true" />}
          title={t({ en: 'Access restricted', id: 'Akses terbatas' }, lang)}
          description={
            deniedText ??
            t(
              {
                en: "Your role can't view this. Ask HR if you think that's wrong.",
                id: 'Peran Anda tidak dapat melihat data ini. Hubungi HR jika menurut Anda ini keliru.',
              },
              lang,
            )
          }
        />
      ) : (
        <EmptyState
          icon={<WifiOff className="h-8 w-8" aria-hidden="true" />}
          title={t({ en: "This didn't load", id: 'Data gagal dimuat' }, lang)}
          description={t(
            {
              en: 'Check your connection and try again. If it keeps happening, tell your NourishOS admin.',
              id: 'Periksa koneksi Anda lalu coba lagi. Jika terus terjadi, beri tahu admin NourishOS.',
            },
            lang,
          )}
          action={
            <Button variant="secondary" onClick={onRetry}>
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              {t({ en: 'Try again', id: 'Coba lagi' }, lang)}
            </Button>
          }
        />
      )}
    </div>
  )
}
