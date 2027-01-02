// Minutes of Meeting end to end: the real callables and the reminder job against the Firestore emulator only.
//
//   npm --prefix functions run build
//   firebase emulators:exec --only firestore --project demo-nourishos "node functions/test/minutes-flow.mjs"
//
// Handlers run through firebase-functions' .run(), like emulator-scheduled.mjs.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
process.env.GCLOUD_PROJECT = 'demo-nourishos'

const { Timestamp } = require('firebase-admin/firestore')
const { db } = require('../lib/lib/admin.js')
const { todayIso, addDaysIso } = require('../lib/lib/timestamps.js')
const api = require('../lib/index.js')

const RUN = Date.now()
const id = (name) => `${name}-${RUN}`
const [WRITER, MEMBER, SCHEDULER, OUTSIDER] = ['writer', 'member', 'scheduler', 'outsider'].map(id)

let passed = 0
async function step(label, fn) {
  await fn()
  passed += 1
  console.log(`  ✓ ${label}`)
}
const call = (fn, uid, data) => api[fn].run({ auth: { uid, token: {} }, data })
const refused = (promise, pattern) => assert.rejects(promise, (error) => pattern.test(error.message) || assert.fail(error.message))
const notices = async (uid) =>
  (await db.collection('notifications').where('recipientUid', '==', uid).get()).docs.map((d) => d.data())
const titles = async (uid) => (await notices(uid)).map((n) => n.title).sort()

await db.doc(`roles/${id('writes')}`).set({ permissions: ['calendar.writeMinutes'] })
await db.doc(`roles/${id('reads')}`).set({ permissions: ['calendar.read', 'calendar.manage'] })
for (const [uid, role] of [[WRITER, 'writes'], [OUTSIDER, 'writes'], [MEMBER, 'reads'], [SCHEDULER, 'reads']]) {
  await db.doc(`users/${uid}`).set({ displayName: uid, roleId: id(role), status: 'active', outletId: 'o', departmentId: 'd' })
}
const event = (patch = {}) => ({
  title: 'HODs Meeting',
  eventType: 'executiveMeeting',
  eventStatus: 'confirmed',
  startAt: Timestamp.fromMillis(Date.now() - 3600_000),
  participants: [WRITER, MEMBER],
  createdBy: SCHEDULER,
  ...patch,
})
const EVENT = id('event')
await db.doc(`calendarEvents/${EVENT}`).set(event())
await db.doc(`calendarEvents/${id('future')}`).set(event({ startAt: Timestamp.fromMillis(Date.now() + 3600_000) }))
await db.doc(`calendarEvents/${id('interview')}`).set(event({ eventType: 'recruitmentInterview' }))
await db.doc(`calendarEvents/${id('cancelled')}`).set(event({ eventStatus: 'cancelled' }))

const today = todayIso()
const content = {
  absentUids: [MEMBER],
  topics: [{ title: 'Sales', notes: 'Up', decision: 'Keep the menu' }],
  actionItems: [{ title: 'Order cups', assignedTo: [MEMBER], dueDate: addDaysIso(7, today), priority: 'high' }],
}
const input = { eventId: EVENT, revision: 0, ...content }
const minutes = async () => (await db.doc(`meetingMinutes/${EVENT}`).get()).data()

console.log('\nMinutes of Meeting')
await step('only a ticked person who is in the meeting can write', async () => {
  await refused(call('saveMeetingMinutes', MEMBER, input), /permission/i)
  await refused(call('saveMeetingMinutes', OUTSIDER, input), /Only people in this meeting/)
  assert.equal(await minutes(), undefined)
})
await step('not before it starts, not for other event types, not when cancelled', async () => {
  await refused(call('saveMeetingMinutes', WRITER, { ...input, eventId: id('future') }), /when the meeting starts/)
  await refused(call('saveMeetingMinutes', WRITER, { ...input, eventId: id('interview') }), /Only Executive Meetings/)
  await refused(call('saveMeetingMinutes', WRITER, { ...input, eventId: id('cancelled') }), /cancelled/)
})
await step('a draft is saved and tells nobody; an outdated editor is refused', async () => {
  await call('saveMeetingMinutes', WRITER, input)
  const saved = await minutes()
  assert.equal(saved.minutesStatus, 'draft')
  assert.deepEqual(saved.readers, [WRITER, MEMBER, SCHEDULER])
  assert.equal(saved.names[MEMBER], MEMBER)
  assert.deepEqual(await titles(MEMBER), [])
  await refused(call('saveMeetingMinutes', WRITER, input), /Someone else changed/)
  await refused(call('addMeetingMinutesCorrection', WRITER, { eventId: EVENT, note: 'x' }), /Only published/)
})
await step('publishing twice at once sends one set of tasks', async () => {
  const both = await Promise.allSettled([1, 2].map(() => call('publishMeetingMinutes', WRITER, { ...input, revision: 1 })))
  assert.equal(both.filter((r) => r.status === 'fulfilled').length, 1)
  const tasks = await db.collection('tasks').where('referenceId', '==', EVENT).get()
  assert.equal(tasks.size, 1)
  assert.equal(tasks.docs[0].id, (await minutes()).actionItems[0].taskId)
  assert.equal((await db.doc(`calendarEvents/${EVENT}`).get()).data().minutesStatus, 'published')
})
await step('participants and the scheduler are told, the assignee gets the task', async () => {
  assert.deepEqual(await titles(MEMBER), ['Meeting Minutes Published', 'New Task Assigned'])
  assert.deepEqual(await titles(SCHEDULER), ['Meeting Minutes Published'])
  assert.deepEqual(await titles(WRITER), [])
  for (const notice of await notices(MEMBER)) assert.ok(!JSON.stringify(notice.push ?? '').includes('Order cups'))
})
await step('published minutes are locked; a correction is added under them', async () => {
  await refused(call('saveMeetingMinutes', WRITER, { ...input, revision: 2 }), /already published/)
  await refused(call('addMeetingMinutesCorrection', MEMBER, { eventId: EVENT, note: 'x' }), /permission/i)
  await call('addMeetingMinutesCorrection', WRITER, { eventId: EVENT, note: 'Sales were flat.' })
  assert.equal((await minutes()).corrections[0].note, 'Sales were flat.')
  assert.ok((await titles(SCHEDULER)).includes('Meeting Minutes Corrected'))
})
await step('a meeting task stays inside the meeting', async () => {
  const { taskId } = (await minutes()).actionItems[0]
  await refused(call('assignTask', MEMBER, { taskId, assignedTo: OUTSIDER }), /in the meeting/)
  await call('completeTask', MEMBER, { taskId })
  assert.ok((await db.collection('activityFeed').where('resourceId', '==', taskId).get()).empty)
})
await step('reminders: 7, 3, 1 day before and once overdue, which also tells the delegator', async () => {
  const base = { sourceModule: 'calendar', assignedTo: [id('doer')], assignedBy: id('boss'), taskStatus: 'assigned' }
  for (const days of [8, 7, 6, 3, 2, 1, 0, -1, -2]) {
    await db.doc(`tasks/${id(`due${days}`)}`).set({ ...base, title: `T${days}`, dueDate: Timestamp.fromMillis(Date.parse(addDaysIso(days, today))) })
  }
  await db.doc(`tasks/${id('done')}`).set({ ...base, title: 'DONE', taskStatus: 'completed', dueDate: Timestamp.fromMillis(Date.parse(addDaysIso(1, today))) })
  await api.remindMeetingTasks.run({})
  const named = async (uid) => (await notices(uid)).map((n) => /"(.*?)"/.exec(n.message)[1]).sort()
  assert.deepEqual(await named(id('doer')), ['T-1', 'T1', 'T3', 'T7'])
  assert.deepEqual(await named(id('boss')), ['T-1'])
})
console.log(`\n✓ ${passed} steps passed`)
process.exit(0)
