import { callFunction } from '@/services/api'
import { subscribeToCollection, where, orderBy } from '@/services/firestore'
import { COLLECTIONS } from '@/constants'
import type { Priority } from '@/constants/statuses'
import type { CalendarConflict, CalendarEvent, CalendarEventType } from '@/types'
import type { QueryConstraint } from 'firebase/firestore'
import type { Unsubscribe } from '@/services/firestore'

export interface CreateCalendarEventInput {
  title: string
  description?: string
  eventType: CalendarEventType
  /** ISO instants — build them with calendarFormat's toIsoInstant(). */
  startAt: string
  endAt: string
  allDay?: boolean
  participants: string[]
  /** Free text — guests with no NourishOS account. Never notified, no conflict/Google-sync effect. */
  otherParticipants?: string
  location?: string
  priority: Priority
  recurrenceRule?: string
  /** Set only on the retry after a conflict warning — E02-US02. */
  overrideReason?: string
}

export function createCalendarEvent(input: CreateCalendarEventInput): Promise<{ eventId: string }> {
  return callFunction('createCalendarEvent', input)
}

export function cancelCalendarEvent(eventId: string, cancellationReason?: string): Promise<{ eventId: string }> {
  return callFunction('cancelCalendarEvent', { eventId, cancellationReason })
}

/** 'all', or the uid whose own events to list — see useCalendarScope. */
export type CalendarScope = 'all' | (string & {})

/**
 * A uid scope takes two queries, one per rule branch it can prove: events the
 * person is invited to, and events they scheduled for others. Nothing is
 * emitted until both have answered.
 */
function subscribeInScope(
  scope: CalendarScope,
  range: QueryConstraint[],
  onChange: (events: CalendarEvent[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const constraints = [...range, orderBy('startAt', 'asc')]
  if (scope === 'all') {
    return subscribeToCollection<CalendarEvent>(COLLECTIONS.CALENDAR_EVENTS, constraints, onChange, onError)
  }

  let invited: CalendarEvent[] | null = null
  let scheduled: CalendarEvent[] | null = null
  const emit = () => {
    if (!invited || !scheduled) return
    const byId = new Map([...invited, ...scheduled].map((event) => [event.id, event]))
    onChange([...byId.values()].sort((a, b) => a.startAt.localeCompare(b.startAt)))
  }
  const stopInvited = subscribeToCollection<CalendarEvent>(
    COLLECTIONS.CALENDAR_EVENTS,
    [where('participants', 'array-contains', scope), ...constraints],
    (rows) => {
      invited = rows
      emit()
    },
    onError,
  )
  const stopScheduled = subscribeToCollection<CalendarEvent>(
    COLLECTIONS.CALENDAR_EVENTS,
    [where('createdBy', '==', scope), ...constraints],
    (rows) => {
      scheduled = rows
      emit()
    },
    onError,
  )
  return () => {
    stopInvited()
    stopScheduled()
  }
}

/**
 * Confirmed and cancelled events from the start of today onward. Past events
 * are deliberately excluded — this is an agenda, and the month view that
 * would need history is deferred (HR_OPERATIONS.md §9.2-F01).
 */
export function subscribeToUpcomingEvents(
  scope: CalendarScope,
  onChange: (events: CalendarEvent[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)

  // A Date here, not an ISO string — startAt is stored as a Firestore
  // Timestamp (createCalendarEvent writes it that way) and the read layer
  // normalises it back to an ISO string for CalendarEvent.
  return subscribeInScope(scope, [where('startAt', '>=', startOfToday)], onChange, onError)
}

/**
 * Confirmed and cancelled events starting within [start, end) — the month
 * view's query (HR_OPERATIONS.md §9.2-F01). Same query shape as
 * subscribeToUpcomingEvents, so both share their indexes.
 */
export function subscribeToEventsInRange(
  scope: CalendarScope,
  start: Date,
  end: Date,
  onChange: (events: CalendarEvent[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return subscribeInScope(scope, [where('startAt', '>=', start), where('startAt', '<', end)], onChange, onError)
}

/**
 * Pulls the conflict list out of a rejected createCalendarEvent call. The
 * backend throws failed-precondition with `{ conflicts }` in details; anything
 * else is a real error and stays the caller's problem.
 */
export function conflictsFromError(error: unknown): CalendarConflict[] | null {
  const details = (error as { details?: { conflicts?: CalendarConflict[] } })?.details
  return details?.conflicts ?? null
}
