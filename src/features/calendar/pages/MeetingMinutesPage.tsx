import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Lock, NotebookPen } from 'lucide-react'
import { Button } from '@/components/ui'
import { DetailSkeleton, EmptyState, LoadError } from '@/components/shared'
import { COLLECTIONS, PERMISSIONS } from '@/constants'
import { toLoadFailure, useAuth, useFirestoreDoc, usePermissions } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { userService } from '@/services/shared'
import type { CalendarEvent } from '@/types'
import { formatEventDay, formatEventTime } from '../calendarFormat'
import { MinutesEditor } from '../minutes/MinutesEditor'
import { MinutesView } from '../minutes/MinutesView'
import { isInMeeting, minutesAccess } from '../minutes/minutesService'

/** One Executive Meeting's minutes: the editor until they are published, then the locked record. */
export function MeetingMinutesPage() {
  useLang()
  const navigate = useNavigate()
  const { eventId } = useParams<{ eventId: string }>()
  const { user } = useAuth()
  const { can } = usePermissions()
  const { data: event, loading, error, retry } = useFirestoreDoc<CalendarEvent>(COLLECTIONS.CALENDAR_EVENTS, eventId)
  const [names, setNames] = useState<Record<string, string>>({})

  useEffect(
    () =>
      userService.subscribeToDirectory(
        (users) => setNames(Object.fromEntries(users.map((entry) => [entry.uid, entry.displayName]))),
        () => setNames({}),
      ),
    [],
  )

  const onlyParticipants = tx('Only the participants and the person who scheduled the meeting can open its minutes.')

  if (error) {
    return <LoadError failure={toLoadFailure(error)} onRetry={retry} deniedText={onlyParticipants} className="max-w-3xl" />
  }
  if (loading || !user) return <DetailSkeleton className="max-w-3xl" />

  const access = event && minutesAccess(event, user.uid, can(PERMISSIONS.CALENDAR_WRITE_MINUTES))

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <Button variant="ghost" className="self-start" onClick={() => navigate('/calendar')}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {tx('Calendar')}
      </Button>

      {event && isInMeeting(event, user.uid) && (
        <div>
          <h1 className="break-words text-xl font-semibold text-foreground">{tx('Minutes: {title}', { title: event.title })}</h1>
          <p className="text-sm text-muted-foreground">
            {formatEventDay(new Date(event.startAt))} · {formatEventTime(new Date(event.startAt))} –{' '}
            {formatEventTime(new Date(event.endAt))}
            {event.location && ` · ${event.location}`}
          </p>
        </div>
      )}

      {event && access === 'read' ? (
        <MinutesView key={event.id} eventId={event.id} uid={user.uid} />
      ) : event && access === 'write' ? (
        <MinutesEditor key={event.id} event={event} nameOf={(uid) => names[uid] ?? uid} />
      ) : event && isInMeeting(event, user.uid) ? (
        <EmptyState
          icon={<NotebookPen className="h-8 w-8" aria-hidden="true" />}
          title={tx('No minutes yet')}
          description={tx('They appear here once they are published.')}
        />
      ) : (
        <EmptyState
          icon={<Lock className="h-8 w-8" aria-hidden="true" />}
          title={tx('Minutes unavailable')}
          description={onlyParticipants}
        />
      )}
    </div>
  )
}
