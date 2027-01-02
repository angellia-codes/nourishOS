import { limit, orderBy, where } from 'firebase/firestore'
import { callFunction } from '@/services/api'
import { getDocument, subscribeToCollection, type Unsubscribe } from '@/services/firestore'
import { COLLECTIONS } from '@/constants'
import type { CalendarEvent, MeetingMinutes, MinutesActionItem, MinutesTopic, Task } from '@/types'

export interface MinutesInput {
  eventId: string
  /** What the editor loaded, so two writers can't overwrite each other. 0 for new minutes. */
  revision: number
  absentUids: string[]
  topics: MinutesTopic[]
  actionItems: MinutesActionItem[]
}

export function saveMeetingMinutes(input: MinutesInput): Promise<{ revision: number }> {
  return callFunction('saveMeetingMinutes', input)
}

export function publishMeetingMinutes(input: MinutesInput): Promise<{ revision: number; taskCount: number }> {
  return callFunction('publishMeetingMinutes', input)
}

export function addMeetingMinutesCorrection(eventId: string, note: string): Promise<void> {
  return callFunction('addMeetingMinutesCorrection', { eventId, note })
}

export function getMinutes(eventId: string): Promise<MeetingMinutes | null> {
  return getDocument<MeetingMinutes>(COLLECTIONS.MEETING_MINUTES, eventId)
}

/** The dashboard's list. Both filters are what the read rule needs to prove the query. */
export function subscribeToMyMinutes(
  uid: string,
  max: number,
  onChange: (minutes: MeetingMinutes[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return subscribeToCollection<MeetingMinutes>(
    COLLECTIONS.MEETING_MINUTES,
    [
      where('readers', 'array-contains', uid),
      where('minutesStatus', '==', 'published'),
      orderBy('publishedAt', 'desc'),
      limit(max),
    ],
    onChange,
    onError,
  )
}

/** The tasks a meeting handed out, readable by everyone in it through `viewers`. */
export function subscribeToMeetingTasks(
  eventId: string,
  uid: string,
  onChange: (tasks: Task[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return subscribeToCollection<Task>(
    COLLECTIONS.TASKS,
    [where('referenceId', '==', eventId), where('viewers', 'array-contains', uid)],
    onChange,
    onError,
  )
}

export function isInMeeting(event: CalendarEvent, uid: string | undefined): boolean {
  return Boolean(uid) && (event.createdBy === uid || event.participants.includes(uid as string))
}

/**
 * What the signed-in person can do with this meeting's minutes. Mirrors the
 * callables and the /meetingMinutes rule (minutes-of-meeting.md §3); they decide.
 */
export function minutesAccess(event: CalendarEvent, uid: string | undefined, canWrite: boolean): 'read' | 'write' | null {
  if (event.eventType !== 'executiveMeeting' || !isInMeeting(event, uid)) return null
  if (event.minutesStatus === 'published') return 'read'
  const open = event.eventStatus === 'confirmed' && new Date(event.startAt).getTime() <= Date.now()
  return open && canWrite ? 'write' : null
}
