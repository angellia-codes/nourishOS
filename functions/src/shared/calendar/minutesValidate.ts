import { AppError } from '../../lib/errors'

/** Pure half of minutes-of-meeting.md: no `db`, so functions/test/meeting-minutes.test.mjs can run it. */

const PRIORITIES = ['critical', 'high', 'medium', 'low'] as const
type Priority = (typeof PRIORITIES)[number]

const MAX_ROWS = 50
const MAX_TITLE = 200
const MAX_TEXT = 5000

export interface MinutesTopic {
  title: string
  notes: string
  decision: string
}

export interface MinutesActionItem {
  title: string
  assignedTo: string[]
  /** 'YYYY-MM-DD', or '' while the draft is unfinished. */
  dueDate: string
  priority: Priority
}

export interface MinutesContent {
  /** Everyone not listed was present. */
  absentUids: string[]
  topics: MinutesTopic[]
  actionItems: MinutesActionItem[]
}

function text(value: unknown, max: number, field: string): string {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new AppError('invalid-argument', `${field} must be text.`)
  const trimmed = value.trim()
  if (trimmed.length > max) throw new AppError('invalid-argument', `${field} must be ${max} characters or fewer.`)
  return trimmed
}

function rows(value: unknown, field: string): Record<string, unknown>[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.some((row) => typeof row !== 'object' || row === null)) {
    throw new AppError('invalid-argument', `${field} must be a list.`)
  }
  if (value.length > MAX_ROWS) throw new AppError('invalid-argument', `${field} can have at most ${MAX_ROWS} rows.`)
  return value as Record<string, unknown>[]
}

function participantUids(value: unknown, participants: string[], message: string): string[] {
  const uids = [...new Set(Array.isArray(value) ? value : [])]
  if (uids.some((uid) => !participants.includes(uid as string))) throw new AppError('invalid-argument', message)
  return uids as string[]
}

export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

/** What a draft may hold: unfinished rows are fine, wrong shapes and non-participants are not. Blank rows are dropped. */
export function parseMinutesContent(input: Record<string, unknown>, participants: string[]): MinutesContent {
  return {
    absentUids: participantUids(input.absentUids, participants, 'Attendance can only list meeting participants.'),
    topics: rows(input.topics, 'Topics')
      .map((row) => ({
        title: text(row.title, MAX_TITLE, 'Topic'),
        notes: text(row.notes, MAX_TEXT, 'Notes'),
        decision: text(row.decision, MAX_TEXT, 'Decision'),
      }))
      .filter((topic) => topic.title || topic.notes || topic.decision),
    actionItems: rows(input.actionItems, 'Action items')
      .map((row) => {
        const dueDate = text(row.dueDate, 10, 'Deadline')
        if (dueDate && !isDateKey(dueDate)) throw new AppError('invalid-argument', 'Deadline must be a valid date.')
        const priority = (row.priority ?? 'medium') as Priority
        if (!PRIORITIES.includes(priority)) {
          throw new AppError('invalid-argument', `priority must be one of: ${PRIORITIES.join(', ')}.`)
        }
        return {
          title: text(row.title, MAX_TITLE, 'Task'),
          assignedTo: participantUids(row.assignedTo, participants, 'Tasks can only go to meeting participants.'),
          dueDate,
          priority,
        }
      })
      .filter((item) => item.title || item.dueDate || item.assignedTo.length > 0),
  }
}

/** Publishing is final and sends the tasks, so every row has to be complete. */
export function assertPublishable(content: MinutesContent, today: string): void {
  if (content.topics.length === 0) throw new AppError('invalid-argument', 'Add at least one topic before publishing.')
  if (content.topics.some((topic) => !topic.title)) {
    throw new AppError('invalid-argument', 'Every topic needs a title.')
  }
  for (const item of content.actionItems) {
    if (!item.title || item.assignedTo.length === 0 || !item.dueDate) {
      throw new AppError('invalid-argument', 'Every action item needs a task, a person and a deadline.')
    }
    if (item.dueDate < today) throw new AppError('invalid-argument', 'A deadline cannot be in the past.')
  }
}

/** Days before the deadline that get a reminder; -1 is the day after it, when the task is overdue. */
const REMINDER_OFFSETS = [7, 3, 1, -1]

/** Both are 'YYYY-MM-DD' in WITA. Null on a day with no reminder. */
export function reminderOffset(dueDate: string, today: string): number | null {
  const days = Math.round((Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
  return REMINDER_OFFSETS.includes(days) ? days : null
}
