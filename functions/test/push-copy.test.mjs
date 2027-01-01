/**
 * Lock-screen text (notifications.md §6 Phase 2) — pure logic, no emulator.
 *
 *   npm test
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { announcementPush, approvalPush, defaultPush, incidentPush, taskPush, vendorReportPush } from '../lib/shared/notifications/pushCopy.js'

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
  test('an HR notification without its own text says nothing about its subject', () => {
    const text = JSON.stringify(
      defaultPush({ type: 'alert', module: 'hr', title: 'Warning Expired', message: 'SP1 for Budi expired.' }),
    )
    assert.ok(!/Warning|SP1|Budi/.test(text))
  })
  test('a known title is shown without the message, an unknown one is not shown', () => {
    const push = (title) => defaultPush({ type: 'alert', module: 'operations', title, message: 'Leak, says Budi' })
    assert.deepEqual(push('Work Order Escalation — Level 2').title, {
      en: 'Work Order Escalation',
      id: 'Eskalasi Work Order',
    })
    assert.equal(push('Work Order Updated').body.en, 'Open NourishOS to see it.')
    assert.equal(push('Budi resigned').title.en, 'New notification')
    assert.equal(push('constructor').title.en, 'New notification')
  })
  test('birthdays and 1% Better Every Day show their text', () => {
    const birthday = { type: 'announcement', module: 'communications', title: 'New Announcement', message: 'Happy Birthday, Budi!' }
    assert.equal(defaultPush(birthday).body.en, 'Happy Birthday, Budi!')
    const daily = { type: 'dailyImprovement', module: 'documents', title: '1% Better Every Day', message: 'Wipe smart' }
    assert.equal(defaultPush(daily).body.id, 'Wipe smart')
  })
  test('long text is cut', () => {
    assert.equal(announcementPush('x'.repeat(5000), 'general').body.en.length, 140)
  })
})
