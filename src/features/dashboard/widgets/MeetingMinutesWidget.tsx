import { useEffect, useState } from 'react'
import { NotebookPen } from 'lucide-react'
import { useAuth, useLoadState } from '@/hooks'
import { subscribeToMyMinutes } from '@/features/calendar/minutes/minutesService'
import { tx, useLang } from '@/lib/i18n'
import { formatDate, formatRelativeTime } from '@/utils'
import { DashboardWidget, WidgetRow } from './DashboardWidget'
import type { MeetingMinutes } from '@/types'

const MAX_ROWS = 5

/** minutes-of-meeting.md §7 — published minutes of the viewer's own meetings, newest first. */
export function MeetingMinutesWidget() {
  useLang()
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const [minutes, setMinutes] = useState<MeetingMinutes[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    if (!uid) return
    return subscribeToMyMinutes(uid, MAX_ROWS, setMinutes, fail)
  }, [uid, attempt, fail])

  // Most staff are never in an Executive Meeting, so an empty card would only be noise.
  // 'denied' means the rules aren't deployed yet: nobody is refused their own list.
  if (failure === 'denied' || (!failure && !minutes?.length)) return null

  return (
    <DashboardWidget
      title={{ en: 'Minutes of Meeting', id: 'Notulen Rapat' }}
      icon={NotebookPen}
      loading={false}
      failure={failure}
      onRetry={retry}
      emptyText={{ en: 'No minutes yet.', id: 'Belum ada notulen.' }}
      className="lg:col-span-2"
    >
      <div className="flex flex-col gap-2">
        {(minutes ?? []).map((entry) => (
          <WidgetRow key={entry.id} to={`/calendar/${entry.eventId}/minutes`}>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{entry.eventTitle}</p>
              <p className="text-xs text-muted-foreground">{formatDate(entry.eventStartAt)}</p>
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">
              {tx('Published {when}', { when: formatRelativeTime(entry.publishedAt) })}
            </span>
          </WidgetRow>
        ))}
      </div>
    </DashboardWidget>
  )
}
