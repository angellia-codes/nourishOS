import { useState } from 'react'
import { BellRing } from 'lucide-react'
import { Button } from '@/components/ui'
import { useAuth, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { turnOffPush, turnOnPush } from '@/lib/push'
import { usePwaStore } from '@/store'

/** Push on/off for this device, at the foot of the notification panel (notifications.md §12). */
export function PushSettings() {
  const lang = useLang()
  const { user } = useAuth()
  const toast = useToast()
  const push = usePwaStore((s) => s.push)
  const [busy, setBusy] = useState(false)

  if (!user || push === 'unavailable') return null
  const uid = user.uid

  async function run(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } catch (error) {
      console.error('Push change failed:', error)
      toast.error(tx('Notifications could not be turned on. Check the connection and try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 border-t border-border p-3">
      {push === 'off' && (
        <>
          <p className="text-xs text-muted-foreground">
            {tx('Get approvals, tasks, incidents and announcements on this device, even when NourishOS is closed.')}
          </p>
          <Button size="sm" disabled={busy} onClick={() => void run(() => turnOnPush(uid, lang))}>
            <BellRing className="mr-1 h-4 w-4" aria-hidden="true" />
            {tx('Turn on notifications')}
          </Button>
        </>
      )}
      {push === 'on' && (
        <>
          <p className="text-xs text-muted-foreground">
            {tx('Notifications are on for this device. Signing out stops them.')}
          </p>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(turnOffPush)}>
            {tx('Turn off')}
          </Button>
        </>
      )}
      {push === 'blocked' && (
        <p className="text-xs text-muted-foreground">
          {tx("Notifications are blocked. Allow them for NourishOS in this device's settings, then open the app again.")}
        </p>
      )}
      {push === 'needsInstall' && (
        <p className="text-xs text-muted-foreground">
          {tx('To get notifications on iPhone or iPad, tap Share, then Add to Home Screen, and open NourishOS from there. Needs iOS 16.4 or later.')}
        </p>
      )}
    </div>
  )
}
