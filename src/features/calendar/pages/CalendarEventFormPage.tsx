import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Input,
  Label,
  Select,
  Spinner,
  Textarea,
} from '@/components/ui'
import { useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { userService } from '@/services/shared'
import { PRIORITY, type Priority, codeLabel } from '@/constants/statuses'
import * as calendarService from '../calendarService'
import { EVENT_TYPE_LABELS, formatIsoDateTime, toIsoInstant } from '../calendarFormat'
import type { CalendarConflict, CalendarEventType } from '@/types'

const TODAY = new Date().toISOString().slice(0, 10)

/** Schedule an event — HR_OPERATIONS.md §9.2 E02-US01, with the §9.2-F07 conflict check on save. */
export function CalendarEventFormPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [eventType, setEventType] = useState<CalendarEventType>('executiveMeeting')
  const [date, setDate] = useState(TODAY)
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('10:00')
  const [location, setLocation] = useState('')
  const [priority, setPriority] = useState<Priority>(PRIORITY.MEDIUM)
  const [participants, setParticipants] = useState<string[]>([])
  const [includeOthers, setIncludeOthers] = useState(false)
  const [otherParticipants, setOtherParticipants] = useState('')
  const [options, setOptions] = useState<userService.DirectoryUser[]>([])
  const [conflicts, setConflicts] = useState<CalendarConflict[] | null>(null)
  const [overrideReason, setOverrideReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    return userService.subscribeToDirectory(setOptions)
  }, [])

  const canSubmit =
    title.trim() !== '' && participants.length > 0 && date !== '' && startTime < endTime && !submitting

  function toggleParticipant(uid: string) {
    setParticipants((current) => (current.includes(uid) ? current.filter((id) => id !== uid) : [...current, uid]))
    // Membership changes invalidate a conflict list computed for the old set.
    setConflicts(null)
  }

  async function handleSubmit() {
    if (!canSubmit) return
    setSubmitting(true)
    try {
      await calendarService.createCalendarEvent({
        title,
        description: description || undefined,
        eventType,
        startAt: toIsoInstant(date, startTime),
        endAt: toIsoInstant(date, endTime),
        participants,
        otherParticipants: includeOthers && otherParticipants.trim() ? otherParticipants.trim() : undefined,
        location: location || undefined,
        priority,
        overrideReason: conflicts && overrideReason.trim() ? overrideReason.trim() : undefined,
      })
      toast.success(tx('Event scheduled — participants notified and the Google Calendar push is queued.'))
      navigate('/calendar')
    } catch (error) {
      const found = calendarService.conflictsFromError(error)
      if (found) {
        setConflicts(found)
        toast.error(tx('Scheduling conflict — review the clash below or schedule anyway with a reason.'))
      } else {
        toast.error(tx('Could not schedule this event. Please try again.'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('New Calendar Event')}</h1>
        <p className="text-sm text-muted-foreground">
          {tx('Participants are notified immediately; the event syncs to the shared Google Calendar.')}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Event Details')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="calTitle">{tx('Title *')}</Label>
            <Input
              id="calTitle"
              placeholder={tx('e.g. "Weekly Ops Review"')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="calType">{tx('Event Type *')}</Label>
              <Select id="calType" value={eventType} onChange={(e) => setEventType(e.target.value as CalendarEventType)}>
                {Object.entries(EVENT_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="calPriority">{tx('Priority *')}</Label>
              <Select id="calPriority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                {Object.values(PRIORITY).map((value) => (
                  <option key={value} value={value}>
                    {codeLabel(value)}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="calDescription">{tx('Description')}</Label>
            <Textarea
              id="calDescription"
              className="min-h-[80px]"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('When & Where')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="calDate">{tx('Date *')}</Label>
            <Input
              id="calDate"
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value)
                setConflicts(null)
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="calStart">{tx('Start *')}</Label>
            <Input
              id="calStart"
              type="time"
              value={startTime}
              onChange={(e) => {
                setStartTime(e.target.value)
                setConflicts(null)
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="calEnd">{tx('End *')}</Label>
            <Input
              id="calEnd"
              type="time"
              value={endTime}
              onChange={(e) => {
                setEndTime(e.target.value)
                setConflicts(null)
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-3">
            <Label htmlFor="calLocation">{tx('Location')}</Label>
            <Input
              id="calLocation"
              placeholder={tx('e.g. "HQ Meeting Room", "Zoom"')}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>
          {startTime >= endTime && (
            <p className="text-sm text-destructive sm:col-span-3">{tx('End time must be after the start time.')}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Participants *')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {options.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tx('No active users available to invite.')}</p>
          ) : (
            options.map((option) => (
              <label key={option.uid} className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                <Checkbox checked={participants.includes(option.uid)} onChange={() => toggleParticipant(option.uid)} />
                {option.displayName}
              </label>
            ))
          )}
          <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
            <Checkbox
              checked={includeOthers}
              onChange={() => {
                setIncludeOthers((current) => !current)
                if (includeOthers) setOtherParticipants('')
              }}
            />
            {tx('Others')}
          </label>
          {includeOthers && (
            <Textarea
              aria-label={tx('Other participants')}
              placeholder={tx('Guests with no NourishOS account — name and, if useful, contact info')}
              value={otherParticipants}
              onChange={(e) => setOtherParticipants(e.target.value)}
            />
          )}
        </CardContent>
      </Card>

      {conflicts && (
        <Card className="border-destructive/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              {tx('Scheduling conflict')}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
              {conflicts.map((conflict, index) => (
                <li key={`${conflict.eventId}-${index}`}>
                  <span className="font-medium text-foreground">{conflict.title}</span>{' '}{tx('— {startAt} to {endAt}', { startAt: formatIsoDateTime(conflict.startAt), endAt: formatIsoDateTime(conflict.endAt) })}
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="calOverride">{tx('Reason for scheduling anyway *')}</Label>
              <Input
                id="calOverride"
                placeholder={tx('Recorded in the audit log')}
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => navigate('/calendar')} disabled={submitting}>
          {tx('Cancel')}
        </Button>
        <Button
          type="button"
          disabled={!canSubmit || (conflicts !== null && overrideReason.trim() === '')}
          onClick={handleSubmit}
        >
          {submitting ? <Spinner className="h-4 w-4" /> : conflicts ? tx('Schedule Anyway') : tx('Schedule Event')}
        </Button>
      </div>
    </div>
  )
}
