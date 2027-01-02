import { useEffect, useMemo, useState } from 'react'
import { MapPin, NotebookPen, Users } from 'lucide-react'
import { Badge, Button, Card, CardContent } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadError } from '@/components/shared'
import { useLoadState } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import type { CalendarEvent } from '@/types'
import * as calendarService from '../calendarService'
import { formatEventDay, formatEventTime } from '../calendarFormat'
import { useCalendarScope } from '../useCalendarScope'
import { MinutesButton } from './MinutesButton'

const WINDOW_DAYS = 90

/** Executive Meetings that have started, newest first — minutes-of-meeting.md §7. */
export function PastMeetings() {
  useLang()
  const scope = useCalendarScope()
  const [windows, setWindows] = useState(1)
  const [events, setEvents] = useState<CalendarEvent[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState(windows)

  useEffect(() => {
    if (!scope) return
    const now = new Date()
    const start = new Date(now)
    start.setDate(start.getDate() - WINDOW_DAYS * windows)
    return calendarService.subscribeToEventsInRange(scope, start, now, setEvents, fail)
  }, [scope, windows, attempt, fail])

  const meetings = useMemo(
    () =>
      (events ?? [])
        .filter((event) => event.eventType === 'executiveMeeting' && event.eventStatus === 'confirmed')
        .reverse(),
    [events],
  )

  if (failure) return <LoadError failure={failure} onRetry={retry} />
  if (events === null) return <ListSkeleton />

  const showOlder = (
    <Button variant="secondary" className="self-center" onClick={() => setWindows((count) => count + 1)}>
      {tx('Show older meetings')}
    </Button>
  )

  if (meetings.length === 0) {
    return (
      <EmptyState
        icon={<NotebookPen className="h-8 w-8" aria-hidden="true" />}
        title={tx('No meetings in the last {days} days', { days: WINDOW_DAYS * windows })}
        description={tx('Executive Meetings move here once they start, with their minutes.')}
        action={showOlder}
      />
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {meetings.map((event) => {
        const start = new Date(event.startAt)
        return (
          <Card key={event.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">{event.title}</span>
                  {event.minutesStatus === 'published' ? (
                    <Badge variant="success">{tx('Minutes published')}</Badge>
                  ) : event.minutesStatus === 'draft' ? (
                    <Badge variant="warning">{tx('Minutes in draft')}</Badge>
                  ) : (
                    <Badge variant="neutral">{tx('No minutes yet')}</Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  {formatEventDay(start)} · {formatEventTime(start)} – {formatEventTime(new Date(event.endAt))}
                </p>
                <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {event.participants.length}
                  </span>
                  {event.location && (
                    <span className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {event.location}
                    </span>
                  )}
                </div>
              </div>
              <MinutesButton event={event} />
            </CardContent>
          </Card>
        )
      })}
      {showOlder}
    </div>
  )
}
