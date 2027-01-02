# Minutes of Meeting

Status: built 2027-01-02. Decisions marked **(Angel)** were made by Angel on that date; the rest are implementation choices.

## 1. Purpose

Executive Meetings in the calendar get written minutes, and the action items in them become tasks. Other event types have no minutes.

## 2. Workflow

Draft → Published. There is **no GM approval** (Angel), so this does not use the Approval Engine.

- Minutes open at the meeting's start time and only for a confirmed event.
- A draft can be saved unfinished. It notifies nobody. `revision` stops two writers from overwriting each other.
- Publishing needs at least one titled topic, and a task, a person and a deadline (today or later) for every action item.
- Publishing locks the minutes, notifies the participants and the scheduler, shows the minutes on their dashboards (Angel), and creates the tasks. The minutes and the tasks are written in one transaction.
- A mistake found later is added as a dated correction. Nothing is edited or deleted.

## 3. Who writes

The `calendar.writeMinutes` permission, **Calendar > Write Minutes** in Settings > Roles & Permissions (Angel). The holder must also be a participant or the scheduler of that meeting: the tick alone never opens another meeting's minutes. This applies to Super Admin too, who can read any published minutes (§4) but not write or correct them from outside. New role documents get it for General Manager, HR Manager and HR & General Admin; existing roles need the tick.

## 4. Who reads

**Participants and the scheduler** (Angel), **plus Super Admin** (Angel asked on 2027-01-02 for Super Admin to open every module and page). `meetingMinutes/{eventId}` (the id is the event's) stores the first two in `readers`. Super Admin reads any published minutes, but not someone else's draft. HR, GM and Director see the event in the calendar but not its minutes unless they are in it. A draft opens only for a reader who can write.

`calendarEvents.minutesStatus` (`draft` / `published`) tells the calendar which button to show. Audit entries hold counts, never the text.

Contents (Angel): attendance (`absentUids`; everyone else was present), topics with notes and decision, then action items. In the app only, with no print or PDF (Angel).

## 5. Tasks

Created through the Task Engine with `sourceModule: 'calendar'`, `taskType: 'followUp'`, `referenceId` = the event.

- **Only participants can be assigned** (Angel). `assignableTo` keeps it that way when a task is reassigned.
- `viewers` lets everyone in the meeting see the task's progress in the minutes, and keeps it out of the company activity feed. Its title stays off lock screens.
- Super Admin, Director and General Manager can read every task in NourishOS, meeting tasks included. That is the existing `tasks` rule.

## 6. Deadline reminders

`remindMeetingTasks`, daily at 08:00 WITA: 7, 3 and 1 day before the deadline, and once the day after it if the task is still open (Angel). The overdue one also goes to the person who published the minutes. Other tasks in NourishOS still have no reminders.

## 7. Screens

- Calendar: a Minutes button on the meeting, and a **Past meetings** tab, because Agenda starts from today. It loads 90 days at a time.
- `/calendar/:eventId/minutes`: the editor, then the locked record.
- Dashboard: Minutes of Meeting, the five newest. Hidden for people who have none.

## 8. Tests

`functions/test/meeting-minutes.test.mjs` (validation, reminder days), `functions/test/minutes-flow.mjs` (the callables against the Firestore emulator), and the `meetingMinutes` block in `functions/test/rules.mjs`.

## 9. Rollout

Deploy the functions, rules and indexes, then tick Calendar > Write Minutes for the roles that take minutes.
