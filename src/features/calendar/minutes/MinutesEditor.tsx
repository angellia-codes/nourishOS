import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, Checkbox, Input, Label, Select, Textarea } from '@/components/ui'
import { FormSkeleton, LoadError } from '@/components/shared'
import { PRIORITY, codeLabel, type Priority } from '@/constants/statuses'
import { useLoadState, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import type { CalendarEvent, MinutesActionItem, MinutesTopic } from '@/types'
import * as minutesService from './minutesService'

interface Draft {
  absentUids: string[]
  topics: MinutesTopic[]
  actionItems: MinutesActionItem[]
}

const BLANK_TOPIC: MinutesTopic = { title: '', notes: '', decision: '' }
const BLANK_ITEM: MinutesActionItem = { title: '', assignedTo: [], dueDate: '', priority: PRIORITY.MEDIUM }

const replaceAt = <T,>(list: T[], index: number, patch: Partial<T>) =>
  list.map((row, i) => (i === index ? { ...row, ...patch } : row))

const toggle = (list: string[], uid: string) => (list.includes(uid) ? list.filter((id) => id !== uid) : [...list, uid])

export function MinutesEditor({ event, nameOf }: { event: CalendarEvent; nameOf: (uid: string) => string }) {
  useLang()
  const toast = useToast()
  const { failure, attempt, fail, retry } = useLoadState()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [revision, setRevision] = useState(0)
  const [dirty, setDirty] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState<'save' | 'publish' | null>(null)
  // Read once: saving the first draft sets minutesStatus, and that must not reload the form.
  const [hasDraft] = useState(Boolean(event.minutesStatus))
  const eventId = event.id

  useEffect(() => {
    if (!hasDraft) {
      setDraft({ absentUids: [], topics: [BLANK_TOPIC], actionItems: [] })
      return
    }
    let active = true
    minutesService.getMinutes(eventId).then((saved) => {
      if (!active) return
      setRevision(saved?.revision ?? 0)
      setDraft({
        absentUids: saved?.absentUids ?? [],
        topics: saved?.topics.length ? saved.topics : [BLANK_TOPIC],
        actionItems: saved?.actionItems ?? [],
      })
    }, (error) => active && fail(error))
    return () => {
      active = false
    }
  }, [eventId, hasDraft, attempt, fail])

  useEffect(() => {
    if (!dirty) return
    const warn = (unload: BeforeUnloadEvent) => unload.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  if (failure) return <LoadError failure={failure} onRetry={retry} />
  if (!draft) return <FormSkeleton className="max-w-3xl" />

  const { absentUids, topics, actionItems } = draft

  function change(patch: Partial<Draft>) {
    setDraft((current) => current && { ...current, ...patch })
    setDirty(true)
    setConfirming(false)
  }

  async function submit(publish: boolean) {
    setBusy(publish ? 'publish' : 'save')
    try {
      const input = { eventId, revision, absentUids, topics, actionItems }
      if (publish) {
        await minutesService.publishMeetingMinutes(input)
        toast.success(tx('Minutes published. Participants have been notified.'))
      } else {
        const saved = await minutesService.saveMeetingMinutes(input)
        setRevision(saved.revision)
        toast.success(tx('Draft saved.'))
      }
      setDirty(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not save the minutes. Please try again.'))
    } finally {
      setConfirming(false)
      setBusy(null)
    }
  }

  return (
    // Locked while saving, so nothing typed in between is lost when the save lands.
    <fieldset disabled={busy !== null} className="flex min-w-0 flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{tx('Attendance')}</CardTitle>
          <p className="text-sm text-muted-foreground">{tx('Untick anyone who was absent.')}</p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {event.participants.map((uid) => (
            <label key={uid} className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
              <Checkbox checked={!absentUids.includes(uid)} onChange={() => change({ absentUids: toggle(absentUids, uid) })} />
              {nameOf(uid)}
            </label>
          ))}
          {event.otherParticipants && (
            <p className="text-sm text-muted-foreground sm:col-span-2">
              {tx('Guests: {names}', { names: event.otherParticipants })}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Topics')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {topics.map((topic, index) => (
            <div key={index} className="flex flex-col gap-3 rounded-md border border-border p-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={`topic-${index}`}>{tx('Topic {number}', { number: index + 1 })}</Label>
                  <RemoveButton label={tx('Remove topic')} onClick={() => change({ topics: topics.filter((_, i) => i !== index) })} />
                </div>
                <Input
                  id={`topic-${index}`}
                  maxLength={200}
                  value={topic.title}
                  onChange={(e) => change({ topics: replaceAt(topics, index, { title: e.target.value }) })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`notes-${index}`}>{tx('Notes')}</Label>
                <Textarea
                  id={`notes-${index}`}
                  className="min-h-[96px]"
                  maxLength={5000}
                  value={topic.notes}
                  onChange={(e) => change({ topics: replaceAt(topics, index, { notes: e.target.value }) })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`decision-${index}`}>{tx('Decision')}</Label>
                <Textarea
                  id={`decision-${index}`}
                  className="min-h-[64px]"
                  maxLength={5000}
                  value={topic.decision}
                  onChange={(e) => change({ topics: replaceAt(topics, index, { decision: e.target.value }) })}
                />
              </div>
            </div>
          ))}
          <Button type="button" variant="secondary" className="self-start" onClick={() => change({ topics: [...topics, BLANK_TOPIC] })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {tx('Add topic')}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Action items')}</CardTitle>
          <p className="text-sm text-muted-foreground">{tx('Each one becomes a task when you publish.')}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {actionItems.map((item, index) => (
            <div key={index} className="flex flex-col gap-3 rounded-md border border-border p-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={`item-${index}`}>{tx('Task {number}', { number: index + 1 })}</Label>
                  <RemoveButton label={tx('Remove task')} onClick={() => change({ actionItems: actionItems.filter((_, i) => i !== index) })} />
                </div>
                <Input
                  id={`item-${index}`}
                  maxLength={200}
                  value={item.title}
                  onChange={(e) => change({ actionItems: replaceAt(actionItems, index, { title: e.target.value }) })}
                />
              </div>
              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className="mb-2 text-sm font-medium text-foreground">{tx('Assign to')}</legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {event.participants.map((uid) => (
                    <label key={uid} className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                      <Checkbox
                        checked={item.assignedTo.includes(uid)}
                        onChange={() => change({ actionItems: replaceAt(actionItems, index, { assignedTo: toggle(item.assignedTo, uid) }) })}
                      />
                      {nameOf(uid)}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`due-${index}`}>{tx('Deadline')}</Label>
                  <Input
                    id={`due-${index}`}
                    type="date"
                    value={item.dueDate}
                    onChange={(e) => change({ actionItems: replaceAt(actionItems, index, { dueDate: e.target.value }) })}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`priority-${index}`}>{tx('Priority')}</Label>
                  <Select
                    id={`priority-${index}`}
                    value={item.priority}
                    onChange={(e) => change({ actionItems: replaceAt(actionItems, index, { priority: e.target.value as Priority }) })}
                  >
                    {Object.values(PRIORITY).map((value) => (
                      <option key={value} value={value}>
                        {codeLabel(value)}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            className="self-start"
            onClick={() => change({ actionItems: [...actionItems, BLANK_ITEM] })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {tx('Add task')}
          </Button>
        </CardContent>
      </Card>

      {confirming ? (
        <Card className="border-primary">
          <CardContent className="flex flex-col gap-4 p-4">
            <p className="text-sm text-foreground">
              {tx('Publish these minutes? They can no longer be edited, participants are notified and the tasks are sent.')}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>
                {tx('Back')}
              </Button>
              <Button type="button" loading={busy === 'publish'} onClick={() => void submit(true)}>
                {tx('Publish')}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" loading={busy === 'save'} onClick={() => void submit(false)}>
            {tx('Save draft')}
          </Button>
          <Button type="button" onClick={() => setConfirming(true)}>
            {tx('Publish')}
          </Button>
        </div>
      )}
    </fieldset>
  )
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="px-3" aria-label={label} title={label} onClick={onClick}>
      <Trash2 className="h-4 w-4" aria-hidden="true" />
    </Button>
  )
}
