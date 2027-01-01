/**
 * Lock-screen text (notifications.md §6 Phase 2) — pure logic, no emulator.
 *
 *   npm test
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { announcementPush, approvalPush, incidentPush, taskPush, vendorReportPush } from '../lib/shared/notifications/pushCopy.js'

describe('push copy', () => {
  test('an HR task never shows its title, which can name a person', () => {
    const text = JSON.stringify(taskPush('Verify onboarding data — Budi Santoso', 'hr'))
    assert.ok(!text.includes('Budi'))
  })
  test('other tasks show their title, in both languages', () => {
    assert.deepEqual(taskPush('Check the freezer', 'communications').body, {
      en: 'Check the freezer',
      id: 'Check the freezer',
    })
  })
  test('an approval says nothing about what is being approved', () => {
    assert.equal(approvalPush().body.en, 'Open NourishOS to review it.')
  })
  test('an incident shows its number and place only', () => {
    assert.equal(incidentPush('INC-2026-001', 'critical', 'Kitchen').body.en, 'INC-2026-001 · Kitchen')
    assert.equal(incidentPush('INC-2026-001', 'reopened').body.id, 'INC-2026-001')
  })
  test('an emergency announcement is titled as a broadcast', () => {
    assert.equal(announcementPush('Close early', 'emergency').title.en, 'Broadcast Message')
    assert.equal(announcementPush('New menu', 'operations').title.id, 'Pengumuman Baru')
  })
  test('a vendor report shows the outlet, and the vendor only when it is not typed', () => {
    assert.equal(vendorReportPush('Nourish Uluwatu', 'Gas').body.en, 'Nourish Uluwatu · Gas')
    assert.equal(vendorReportPush('Nourish Uluwatu', null).body.en, 'Nourish Uluwatu')
  })
  test('long text is cut', () => {
    assert.equal(announcementPush('x'.repeat(5000), 'general').body.en.length, 140)
  })
})
