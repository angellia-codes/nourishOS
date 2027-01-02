import { onSchedule } from 'firebase-functions/v2/scheduler'
import { logger } from 'firebase-functions/v2'
import { Timestamp } from 'firebase-admin/firestore'
import { db, COLLECTIONS, REGION, BUSINESS_TIME_ZONE, addDaysIso, todayIso } from '../../lib'
import { sendNotificationInternal } from '../notifications'
import { TERMINAL_TASK_STATUSES } from '../tasks'
import { reminderOffset } from './minutesValidate'

/**
 * Deadline reminders for meeting tasks — minutes-of-meeting.md §6: 7, 3 and 1
 * day before, then once the day after the deadline, which also tells the person
 * who delegated it. Each offset matches exactly one daily run, so no
 * "reminder sent" flag is needed.
 */
export const remindMeetingTasks = onSchedule(
  { schedule: '0 8 * * *', timeZone: BUSINESS_TIME_ZONE, region: REGION },
  async () => {
    const today = todayIso()
    // Deadlines are stored as midnight UTC of their date key (newTaskData).
    const snap = await db
      .collection(COLLECTIONS.TASKS)
      .where('sourceModule', '==', 'calendar')
      .where('dueDate', '>=', Timestamp.fromMillis(Date.parse(addDaysIso(-1, today))))
      .where('dueDate', '<=', Timestamp.fromMillis(Date.parse(addDaysIso(7, today))))
      .get()

    for (const doc of snap.docs) {
      const task = doc.data()
      const dueDate = (task.dueDate as Timestamp).toDate().toISOString().slice(0, 10)
      const offset = reminderOffset(dueDate, today)
      if (offset === null || TERMINAL_TASK_STATUSES.includes(task.taskStatus as string)) continue

      const overdue = offset < 0
      const recipients = new Set([...(task.assignedTo as string[]), ...(overdue ? [task.assignedBy as string] : [])])
      try {
        await Promise.all(
          [...recipients].map((recipientUid) =>
            sendNotificationInternal({
              type: 'task',
              title: overdue ? 'Meeting Task Overdue' : 'Meeting Task Due Soon',
              message: overdue
                ? `"${task.title as string}" was due on ${dueDate} and is not done yet.`
                : `"${task.title as string}" is due in ${offset} day${offset === 1 ? '' : 's'}, on ${dueDate}.`,
              module: 'calendar',
              priority: overdue ? 'high' : 'medium',
              recipientUid,
              senderUid: task.assignedBy as string,
              referenceModule: 'calendar',
              referenceId: doc.id,
              actionUrl: `/communications/tasks/${doc.id}`,
            }),
          ),
        )
      } catch (error) {
        logger.error(`Meeting task reminder failed for ${doc.id}`, error)
      }
    }
  },
)
