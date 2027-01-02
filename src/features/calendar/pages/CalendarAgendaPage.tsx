import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, MapPin, Plus, Users } from 'lucide-react'
import { Badge, Button, Card, CardContent, Select, Spinner, Tabs, TabPanel } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadError, PermissionGuard } from '@/components/shared'
import { DEPARTMENTS, OUTLETS, PERMISSIONS } from '@/constants'
import { useLoadState, useToast } from '@/hooks'
import { tx, useLang, txServer } from '@/lib/i18n'
import { codeLabel } from '@/constants/statuses'
import * as calendarService from '../calendarService'
import { useCalendarScope } from '../useCalendarScope'
import { subscribeToDirectory, type DirectoryUser } from '@/services/shared/userService'
import { CalendarMonthView } from '../components/CalendarMonthView'
import { MinutesButton } from '../minutes/MinutesButton'
import { PastMeetings } from '../minutes/PastMeetings'
import {
  EVENT_PRIORITY_VARIANT,
  EVENT_TYPE_COLORS,
  EVENT_TYPE_LABELS,
  SYNC_STATUS_LABELS,
  formatEventDay,
  formatEventTime,
} from '../calendarFormat'
import { CALENDAR_HOLIDAYS, HOLIDAY_AUDIENCE_LABELS, holidaysOn } from '../publicHolidays'
import type { CalendarEvent, CalendarEventType } from '@/types'

const DEPARTMENT_NAMES: Record<string, string> = Object.fromEntries(DEPARTMENTS.map((d) => [d.id, d.name]))
const OUTLET_NAMES: Record<string, string> = Object.fromEntries(OUTLETS.map((o) => [o.id, o.name]))

/** Executive Calendar agenda — HR_OPERATIONS.md §9.2-F02 (agenda/list view). */
export function CalendarAgendaPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const [events, setEvents] = useState<CalendarEvent[] | null>(null)
  const scope = useCalendarScope()
  const { failure, attempt, fail, retry } = useLoadState()
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [directory, setDirectory] = useState<DirectoryUser[]>([])
  const [view, setView] = useState<'agenda' | 'month' | 'past'>('agenda')
  const [typeFilter, setTypeFilter] = useState<CalendarEventType | 'publicHoliday' | ''>('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [outletFilter, setOutletFilter] = useState('')
  const [ownerFilter, setOwnerFilter] = useState('')

  useEffect(() => {
    if (!scope) return
    return calendarService.subscribeToUpcomingEvents(scope, setEvents, fail)
  }, [scope, attempt, fail])

  useEffect(() => subscribeToDirectory(setDirectory), [])

  const ownerName = useMemo(() => new Map(directory.map((u) => [u.uid, u.displayName])), [directory])

  const filteredEvents = useMemo(
    () =>
      (events ?? []).filter((event) => {
        if (typeFilter && event.eventType !== typeFilter) return false
        if (departmentFilter && event.departmentId !== departmentFilter) return false
        if (outletFilter && event.outletId !== outletFilter) return false
        if (ownerFilter && event.createdBy !== ownerFilter) return false
        return true
      }),
    [events, typeFilter, departmentFilter, outletFilter, ownerFilter],
  )

  function clearFilters() {
    setTypeFilter('')
    setDepartmentFilter('')
    setOutletFilter('')
    setOwnerFilter('')
  }

  async function handleCancel(event: CalendarEvent) {
    setCancellingId(event.id)
    try {
      await calendarService.cancelCalendarEvent(event.id)
      toast.success(tx('"{title}" cancelled — the Google Calendar copy is removed too.', { title: event.title }))
    } catch {
      toast.error(tx('Could not cancel this event. Please try again.'))
    } finally {
      setCancellingId(null)
    }
  }

  // Holidays have no department, outlet or owner, so those filters hide them.
  const showHolidays = (!typeFilter || typeFilter === 'publicHoliday') && !departmentFilter && !outletFilter && !ownerFilter
  const days = groupByDay(filteredEvents, showHolidays ? upcomingHolidayDates() : [])
  const departmentIds = Array.from(new Set((events ?? []).map((e) => e.departmentId).filter((id): id is string => Boolean(id))))
  const outletIds = Array.from(new Set((events ?? []).map((e) => e.outletId).filter((id): id is string => Boolean(id))))
  const ownerIds = Array.from(new Set((events ?? []).map((e) => e.createdBy)))

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Executive Calendar')}</h1>
          <p className="text-sm text-muted-foreground">{tx('Meetings, interviews, reviews and events from today onward.')}</p>
        </div>
        <PermissionGuard permission={PERMISSIONS.CALENDAR_CREATE}>
          <Button onClick={() => navigate('/calendar/new')}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {tx('New Event')}
          </Button>
        </PermissionGuard>
      </div>

      <Tabs
        items={[
          { value: 'agenda', label: tx('Agenda') },
          { value: 'month', label: tx('Month') },
          { value: 'past', label: tx('Past meetings') },
        ]}
        value={view}
        onValueChange={(v) => setView(v as 'agenda' | 'month' | 'past')}
      />

      {view === 'month' ? (
        <CalendarMonthView />
      ) : view === 'past' ? (
        <PastMeetings />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as CalendarEventType | 'publicHoliday' | '')} aria-label={tx('Filter by type')}>
              <option value="">{tx('All types')}</option>
              {Object.keys(EVENT_TYPE_LABELS).map((type) => (
                <option key={type} value={type}>
                  {EVENT_TYPE_LABELS[type as CalendarEventType]}
                </option>
              ))}
              <option value="publicHoliday">{tx('Public Holiday')}</option>
            </Select>
            <Select value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)} aria-label={tx('Filter by department')}>
              <option value="">{tx('All departments')}</option>
              {departmentIds.map((id) => (
                <option key={id} value={id}>
                  {DEPARTMENT_NAMES[id] ?? id}
                </option>
              ))}
            </Select>
            <Select value={outletFilter} onChange={(e) => setOutletFilter(e.target.value)} aria-label={tx('Filter by outlet')}>
              <option value="">{tx('All outlets')}</option>
              {outletIds.map((id) => (
                <option key={id} value={id}>
                  {OUTLET_NAMES[id] ?? id}
                </option>
              ))}
            </Select>
            <Select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} aria-label={tx('Filter by owner')}>
              <option value="">{tx('All owners')}</option>
              {ownerIds.map((uid) => (
                <option key={uid} value={uid}>
                  {ownerName.get(uid) ?? uid}
                </option>
              ))}
            </Select>
          </div>

          <TabPanel value="agenda" activeValue="agenda">
            {failure ? (
              <LoadError failure={failure} onRetry={retry} />
            ) : events === null ? (
              <ListSkeleton />
            ) : days.length === 0 && (events.length > 0 || typeFilter) ? (
              <EmptyState
                icon={<CalendarDays className="h-8 w-8" aria-hidden="true" />}
                title={tx('No events match these filters')}
                description={tx('Clear the filters to see everything coming up.')}
                action={
                  <Button variant="secondary" onClick={clearFilters}>
                    {tx('Clear filters')}
                  </Button>
                }
              />
            ) : (
              <CalendarAgendaBody days={days} showHolidays={showHolidays} cancellingId={cancellingId} onCancel={handleCancel} />
            )}
          </TabPanel>
        </>
      )}
    </div>
  )
}

function CalendarAgendaBody({
  days,
  showHolidays,
  cancellingId,
  onCancel,
}: {
  days: [string, CalendarEvent[]][]
  showHolidays: boolean
  cancellingId: string | null
  onCancel: (event: CalendarEvent) => void
}) {
  useLang()
  return (
    <div className="flex flex-col gap-4">
      {days.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-8 w-8" aria-hidden="true" />}
          title={tx('Nothing scheduled')}
          description={tx('Upcoming meetings, interviews and reviews will appear here.')}
        />
      ) : (
        days.map(([dayKey, dayEvents]) => (
          <div key={dayKey} className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-muted-foreground">{formatEventDay(new Date(`${dayKey}T00:00:00`))}</h2>
            {showHolidays &&
              holidaysOn(dayKey).map((holiday) => (
                <div
                  key={holiday.name}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-sunken px-4 py-2 text-sm"
                >
                  <span className="font-medium text-foreground">{holiday.name}</span>
                  <Badge variant="warning">{tx('Public Holiday')}</Badge>
                  <span className="text-muted-foreground">{HOLIDAY_AUDIENCE_LABELS[holiday.audience]}</span>
                </div>
              ))}
            {dayEvents.map((event) => {
              const start = new Date(event.startAt)
              const end = new Date(event.endAt)
              const cancelled = event.eventStatus === 'cancelled'
              const pendingApproval = event.eventStatus === 'pendingApproval'

              return (
                <Card key={event.id} className={cancelled ? 'opacity-60' : undefined}>
                  <CardContent className="flex flex-col gap-2 py-4">
                    <div className="flex items-start gap-3">
                      <span
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: EVENT_TYPE_COLORS[event.eventType] }}
                        aria-hidden="true"
                      />
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`font-medium text-foreground ${cancelled ? 'line-through' : ''}`}>
                            {txServer(event.title)}
                          </span>
                          <Badge variant={EVENT_PRIORITY_VARIANT[event.priority]}>{codeLabel(event.priority)}</Badge>
                          {cancelled && <Badge variant="neutral">{tx('Cancelled')}</Badge>}
                          {pendingApproval && <Badge variant="warning">{tx('Pending Approval')}</Badge>}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {event.allDay ? tx('All day') : `${formatEventTime(start)} – ${formatEventTime(end)}`} ·{' '}
                          {EVENT_TYPE_LABELS[event.eventType]}
                        </p>
                      </div>
                      {!cancelled && event.minutesStatus !== 'published' && (
                        <PermissionGuard permission={PERMISSIONS.CALENDAR_MANAGE}>
                          <Button
                            variant="ghost"
                            onClick={() => onCancel(event)}
                            disabled={cancellingId === event.id}
                          >
                            {cancellingId === event.id ? <Spinner className="h-4 w-4" /> : tx('Cancel')}
                          </Button>
                        </PermissionGuard>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-4 pl-[22px] text-sm text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        {tx('{participantsCount} participant{s}{value}', { participantsCount: event.participants.length, s: event.participants.length === 1 ? '' : 's', value: event.otherParticipants && ` + ${event.otherParticipants}` })}
                      </span>
                      {event.location && (
                        <span className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          {event.location}
                        </span>
                      )}
                      {event.syncStatus !== 'synced' && <span>{SYNC_STATUS_LABELS[event.syncStatus]}</span>}
                    </div>
                    <div className="pl-[22px] empty:hidden">
                      <MinutesButton event={event} />
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        ))
      )}
    </div>
  )
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** Today onward, like the events beside them. */
function upcomingHolidayDates(): string[] {
  const today = dateKey(new Date())
  return CALENDAR_HOLIDAYS.map((h) => h.date).filter((date) => date >= today)
}

/** Groups events under a 'YYYY-MM-DD' key, in date order, with an empty group for a holiday that has no events. */
function groupByDay(events: CalendarEvent[], holidayDates: string[]): [string, CalendarEvent[]][] {
  const byDay = new Map<string, CalendarEvent[]>(holidayDates.map((date) => [date, []]))
  for (const event of events) {
    const key = dateKey(new Date(event.startAt))
    byDay.set(key, [...(byDay.get(key) ?? []), event])
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))
}
