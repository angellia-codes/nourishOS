import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, StatusPill, Textarea } from '@/components/ui'
import { DetailSkeleton, LoadError } from '@/components/shared'
import { COLLECTIONS, PERMISSIONS } from '@/constants'
import { codeLabel } from '@/constants/statuses'
import { toLoadFailure, useFirestoreDoc, usePermissions, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { formatDate, formatDateTime } from '@/utils'
import {
  TASK_PRIORITY_VARIANT,
  TASK_STATUS_ICON,
  TASK_STATUS_LABELS,
  TASK_STATUS_TONE,
} from '@/features/communications/tasks/taskFormat'
import type { MeetingMinutes, Task } from '@/types'
import * as minutesService from './minutesService'

/** Published minutes: locked, with live task progress and dated corrections. */
export function MinutesView({ eventId, uid, inMeeting }: { eventId: string; uid: string; inMeeting: boolean }) {
  useLang()
  const toast = useToast()
  const { can } = usePermissions()
  const canCorrect = inMeeting && can(PERMISSIONS.CALENDAR_WRITE_MINUTES)
  const { data: minutes, loading, error, retry } = useFirestoreDoc<MeetingMinutes>(COLLECTIONS.MEETING_MINUTES, eventId)
  const [tasks, setTasks] = useState<Record<string, Task>>({})
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(
    () =>
      minutesService.subscribeToMeetingTasks(
        eventId,
        inMeeting ? uid : null,
        (rows) => setTasks(Object.fromEntries(rows.map((task) => [task.id, task]))),
        () => setTasks({}),
      ),
    [eventId, uid, inMeeting],
  )

  if (error) return <LoadError failure={toLoadFailure(error)} onRetry={retry} />
  if (loading || !minutes) return <DetailSkeleton className="w-full max-w-3xl" />

  const nameOf = (id: string) => minutes.names[id] ?? id
  const present = minutes.participants.filter((id) => !minutes.absentUids.includes(id))

  async function addCorrection() {
    setBusy(true)
    try {
      await minutesService.addMeetingMinutesCorrection(eventId, note.trim())
      setNote('')
      toast.success(tx('Correction added.'))
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : tx('Could not add the correction. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {tx('Published by {name} on {date}', { name: nameOf(minutes.publishedBy ?? ''), date: formatDateTime(minutes.publishedAt) })}
      </p>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Attendance')}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <People label={tx('Present::meeting')} names={present.map(nameOf)} />
            <People label={tx('Absent::meeting')} names={minutes.absentUids.map(nameOf)} />
            {minutes.otherParticipants && <People label={tx('Guests')} names={[minutes.otherParticipants]} />}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Topics')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col divide-y divide-border">
          {minutes.topics.map((topic, index) => (
            <section key={index} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
              <h3 className="break-words font-medium text-foreground">
                {index + 1}. {topic.title}
              </h3>
              {topic.notes && <p className="whitespace-pre-wrap break-words text-sm text-foreground">{topic.notes}</p>}
              {topic.decision && (
                <div className="rounded-md bg-sunken p-3">
                  <p className="text-xs font-medium text-muted-foreground">{tx('Decision')}</p>
                  <p className="whitespace-pre-wrap break-words text-sm text-foreground">{topic.decision}</p>
                </div>
              )}
            </section>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Action items')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {minutes.actionItems.length === 0 && <p className="text-sm text-muted-foreground">{tx('No tasks came out of this meeting.')}</p>}
          {minutes.actionItems.map((item, index) => {
            const task = item.taskId ? tasks[item.taskId] : undefined
            const assignees = task?.assignedTo ?? item.assignedTo
            // Everyone in the meeting sees the progress; the task page is for the people it involves.
            const canOpen = task && (assignees.includes(uid) || task.assignedBy === uid)
            return (
              <div key={item.taskId ?? index} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3">
                <div className="min-w-0">
                  {canOpen ? (
                    <Link to={`/communications/tasks/${task.id}`} className="break-words text-sm font-medium text-primary hover:underline">
                      {item.title}
                    </Link>
                  ) : (
                    <p className="break-words text-sm font-medium text-foreground">{item.title}</p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {assignees.map(nameOf).join(', ')} · {tx('Due {dueDate}', { dueDate: formatDate(item.dueDate) })}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant={TASK_PRIORITY_VARIANT[item.priority]}>{codeLabel(item.priority)}</Badge>
                  {task && (
                    <StatusPill
                      tone={TASK_STATUS_TONE[task.taskStatus]}
                      icon={TASK_STATUS_ICON[task.taskStatus]}
                      label={TASK_STATUS_LABELS[task.taskStatus]}
                    />
                  )}
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>

      {(minutes.corrections.length > 0 || canCorrect) && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Corrections')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {minutes.corrections.map((correction, index) => (
              <div key={index} className="rounded-md border border-border p-3">
                <p className="text-xs text-muted-foreground">
                  {correction.byName} · {formatDateTime(correction.at)}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{correction.note}</p>
              </div>
            ))}
            {canCorrect && (
              <div className="flex flex-col gap-2">
                <Textarea
                  aria-label={tx('Add a correction')}
                  placeholder={tx('Published minutes are locked. Write what needs correcting here.')}
                  maxLength={2000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <Button
                  variant="secondary"
                  className="self-end"
                  loading={busy}
                  disabled={note.trim() === ''}
                  onClick={() => void addCorrection()}
                >
                  {tx('Add correction')}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function People({ label, names }: { label: string; names: string[] }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words text-foreground">{names.length ? names.join(', ') : '—'}</dd>
    </div>
  )
}
