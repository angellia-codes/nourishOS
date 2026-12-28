// Pins the shape check on a shift report's per-item checklist notes and photos.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT ?? 'demo-nourishos'
const { checklistDetails, MAX_CHECKLIST_PHOTOS } = require('../lib/operations/shiftReports/helpers.js')

const known = new Set(['lights_on', 'cash_float'])

describe('checklistDetails', () => {
  test('a client that sends nothing (an older app build) gets an empty record', () => {
    assert.deepEqual(checklistDetails(undefined, known), {})
  })

  test('notes are trimmed and capped, and empty items are dropped', () => {
    const result = checklistDetails(
      { lights_on: { notes: `  ${'x'.repeat(600)}`, photoFileIds: [] }, cash_float: { notes: '  ', photoFileIds: [] } },
      known,
    )
    assert.deepEqual(Object.keys(result), ['lights_on'])
    assert.equal(result.lights_on.notes.length, 500)
  })

  test('a photo without a note is kept', () => {
    assert.deepEqual(checklistDetails({ lights_on: { photoFileIds: ['abc123'] } }, known), {
      lights_on: { notes: '', photoFileIds: ['abc123'] },
    })
  })

  test('unknown items, malformed ids and too many photos are rejected', () => {
    assert.throws(() => checklistDetails({ nope: { notes: 'x' } }, known), /Unknown checklist item/)
    assert.throws(() => checklistDetails({ lights_on: { photoFileIds: ['a/b'] } }, known), /file ids/)
    assert.throws(() => checklistDetails({ lights_on: { photoFileIds: 'abc' } }, known), /file ids/)
    const tooMany = Array.from({ length: MAX_CHECKLIST_PHOTOS + 1 }, (_, i) => `f${i}`)
    assert.throws(() => checklistDetails({ lights_on: { photoFileIds: tooMany } }, known), /at most/)
  })
})
