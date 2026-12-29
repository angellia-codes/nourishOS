/**
 * 1% Better Every Day — pure logic, no emulator (one-percent-better.md §4).
 *
 *   npm test
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { notificationMessage, posterPathFrom, validateDate, validateFields } from '../lib/documents/dailyImprovements/validate.js'
import { ROLE_PERMISSIONS } from '../lib/lib/organization.js'

const fields = {
  category: 'foh',
  audience: ' Cashier ',
  topic: { en: ' Repeat the order back ', id: 'Ulangi pesanan tamu' },
  doThis: { en: 'Read the order back.', id: '' },
  avoid: { en: 'Rush the order.' },
  impact: { en: 'Fewer remakes.', id: 'Lebih sedikit pesanan diulang.' },
}

describe('validateDate', () => {
  test('today and past days pass', () => {
    assert.equal(validateDate('2027-01-05', '2027-01-05'), '2027-01-05')
    assert.equal(validateDate('2027-01-03', '2027-01-05'), '2027-01-03')
  })
  test('a future day is refused, because publishing notifies everyone at once', () => {
    assert.throws(() => validateDate('2027-01-06', '2027-01-05'), /on its day or later/)
  })
  test('anything that is not a real calendar date is refused', () => {
    for (const bad of [undefined, 5, '', '5 Jan 2027', '2027-02-30', '2027-13-01', '2027-01-05/x']) {
      assert.throws(() => validateDate(bad, '2099-12-31'), /Choose a date/)
    }
  })
})

describe('validateFields', () => {
  test('trims, and leaves missing Indonesian lines empty', () => {
    const out = validateFields(fields)
    assert.equal(out.audience, 'Cashier')
    assert.equal(out.topic.en, 'Repeat the order back')
    assert.deepEqual(out.avoid, { en: 'Rush the order.', id: '' })
  })
  test('both topics, every English line and a known category are required', () => {
    assert.throws(() => validateFields({ ...fields, topic: { en: 'x' } }), /Topic \(Indonesian\)/)
    assert.throws(() => validateFields({ ...fields, doThis: { id: 'x' } }), /Do \(English\)/)
    assert.throws(() => validateFields({ ...fields, category: 'FOH' }), /category/)
    assert.throws(() => validateFields(null), /category/)
  })
  test('long lines are refused', () => {
    assert.throws(() => validateFields({ ...fields, impact: { en: 'x'.repeat(301) } }), /300/)
  })
})

describe('posterPathFrom', () => {
  const file = {
    fileStatus: 'available',
    module: 'documents',
    resourceType: 'dailyImprovement',
    resourceId: '2027-01-05',
    fileType: 'jpg',
    storagePath: 'documents/dailyImprovement/2027-01-05/1_poster.jpg',
  }
  test('a picture uploaded for that day passes', () => {
    assert.equal(posterPathFrom(file, '2027-01-05'), file.storagePath)
  })
  test("another record's file, another day's poster, a PDF and a missing file do not", () => {
    assert.throws(() => posterPathFrom({ ...file, module: 'hr' }, '2027-01-05'))
    assert.throws(() => posterPathFrom(file, '2027-01-06'))
    assert.throws(() => posterPathFrom({ ...file, fileType: 'pdf' }, '2027-01-05'), /JPG, PNG or WebP/)
    assert.throws(() => posterPathFrom({ ...file, fileStatus: 'deleted' }, '2027-01-05'))
    assert.throws(() => posterPathFrom(undefined, '2027-01-05'))
  })
})

test('the notification carries both languages', () => {
  assert.equal(notificationMessage(fields.topic), ' Repeat the order back  · Ulangi pesanan tamu')
  assert.equal(notificationMessage({ en: 'FIFO', id: 'FIFO' }), 'FIFO')
})

test('only the two HR roles hold the publish permission (superAdmin bypasses it)', () => {
  const holders = Object.keys(ROLE_PERMISSIONS).filter((role) => ROLE_PERMISSIONS[role].includes('dailyImprovement.publish'))
  assert.deepEqual(holders.sort(), ['hrGeneralAdmin', 'hrManager'])
})
