// Minutes of Meeting (docs/modules/minutes-of-meeting.md): what a draft may hold, what publishing requires,
// and which days send a deadline reminder.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { parseMinutesContent, assertPublishable, reminderOffset } = require('../lib/shared/calendar/minutesValidate.js')

const PEOPLE = ['a', 'b']
const TODAY = '2027-01-15'
const item = { title: 'Order cups', assignedTo: ['b'], dueDate: '2027-01-20', priority: 'high' }
const full = { absentUids: ['a'], topics: [{ title: 'Sales', notes: ' Up ', decision: '' }], actionItems: [item] }

describe('draft', () => {
  test('unfinished rows are kept, blank ones dropped, text trimmed', () => {
    const parsed = parseMinutesContent(
      { topics: [{ notes: ' half ' }, { title: ' ' }], actionItems: [{ title: 'x' }, { priority: 'low' }] },
      PEOPLE,
    )
    assert.deepEqual(parsed.topics, [{ title: '', notes: 'half', decision: '' }])
    assert.deepEqual(parsed.actionItems, [{ title: 'x', assignedTo: [], dueDate: '', priority: 'medium' }])
    assert.deepEqual(parsed.absentUids, [])
  })

  test('only participants can be given a task or marked absent', () => {
    assert.throws(() => parseMinutesContent({ actionItems: [{ ...item, assignedTo: ['b', 'outsider'] }] }, PEOPLE), /participants/)
    assert.throws(() => parseMinutesContent({ absentUids: ['outsider'] }, PEOPLE), /participants/)
  })

  test('wrong shapes are refused', () => {
    for (const bad of [
      { topics: 'text' },
      { topics: [null] },
      { topics: [{ title: 5 }] },
      { topics: [{ title: 'x'.repeat(201) }] },
      { topics: Array(51).fill({ title: 'x' }) },
      { actionItems: [{ ...item, dueDate: '2027-02-30' }] },
      { actionItems: [{ ...item, priority: 'urgent' }] },
    ]) {
      assert.throws(() => parseMinutesContent(bad, PEOPLE), { code: 'invalid-argument' })
    }
  })
})

describe('publish', () => {
  const publish = (patch) => assertPublishable(parseMinutesContent({ ...full, ...patch }, PEOPLE), TODAY)

  test('complete minutes pass, with or without action items, and a deadline today is fine', () => {
    publish({})
    publish({ actionItems: [] })
    publish({ actionItems: [{ ...item, dueDate: TODAY }] })
  })

  test('needs a titled topic and complete action items', () => {
    assert.throws(() => publish({ topics: [] }), /at least one topic/)
    assert.throws(() => publish({ topics: [{ notes: 'x' }] }), /needs a title/)
    for (const gap of [{ title: '' }, { assignedTo: [] }, { dueDate: '' }]) {
      assert.throws(() => publish({ actionItems: [{ ...item, ...gap }] }), /a person and a deadline/)
    }
    assert.throws(() => publish({ actionItems: [{ ...item, dueDate: '2027-01-14' }] }), /in the past/)
  })
})

test('reminders go out 7, 3 and 1 day before, and once the day after', () => {
  const sent = []
  for (let day = 1; day <= 31; day += 1) {
    const offset = reminderOffset('2027-01-20', `2027-01-${String(day).padStart(2, '0')}`)
    if (offset !== null) sent.push([day, offset])
  }
  assert.deepEqual(sent, [[13, 7], [17, 3], [19, 1], [21, -1]])
})
