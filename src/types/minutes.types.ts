import type { BaseDocument } from './firestore.types'
import type { Priority } from '@/constants/statuses'

export type MinutesStatus = 'draft' | 'published'

export interface MinutesTopic {
  title: string
  notes: string
  decision: string
}

export interface MinutesActionItem {
  title: string
  assignedTo: string[]
  /** 'YYYY-MM-DD'; empty while the draft is unfinished. */
  dueDate: string
  priority: Priority
  /** Set when publishing creates the task. */
  taskId?: string | null
}

export interface MinutesCorrection {
  note: string
  by: string
  byName: string
  at: string
}

/** minutes-of-meeting.md §4. The document id is the calendar event's id. */
export interface MeetingMinutes extends BaseDocument {
  eventId: string
  eventTitle: string
  eventStartAt: string
  participants: string[]
  /** Participants plus the scheduler: everyone who may read this. */
  readers: string[]
  /** uid -> display name when last saved, so people who leave keep their name here. */
  names: Record<string, string>
  otherParticipants?: string | null
  absentUids: string[]
  topics: MinutesTopic[]
  actionItems: MinutesActionItem[]
  corrections: MinutesCorrection[]
  revision: number
  minutesStatus: MinutesStatus
  publishedAt?: string | null
  publishedBy?: string | null
}
