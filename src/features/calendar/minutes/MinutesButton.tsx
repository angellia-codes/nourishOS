import { useNavigate } from 'react-router-dom'
import { NotebookPen } from 'lucide-react'
import { Button } from '@/components/ui'
import { PERMISSIONS } from '@/constants'
import { useAuth, usePermissions } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import type { CalendarEvent } from '@/types'
import { minutesAccess } from './minutesService'

/** Renders nothing for other event types, or when there is nothing this person can open. */
export function MinutesButton({ event }: { event: CalendarEvent }) {
  useLang()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { can } = usePermissions()
  const access = minutesAccess(event, user?.uid, can(PERMISSIONS.CALENDAR_WRITE_MINUTES))
  if (!access) return null

  return (
    <Button size="sm" variant="secondary" onClick={() => navigate(`/calendar/${event.id}/minutes`)}>
      <NotebookPen className="h-4 w-4" aria-hidden="true" />
      {access === 'read' ? tx('Read minutes') : event.minutesStatus === 'draft' ? tx('Continue minutes') : tx('Write minutes')}
    </Button>
  )
}
