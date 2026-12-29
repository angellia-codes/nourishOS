// Pins what a security shift report must contain, and that the option ids match the client's.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT ?? 'demo-nourishos'
const {
  validateReportFields,
  MAX_SECTION_PHOTOS,
  REPORT_AREAS,
  REPORT_OUTLETS,
  REPORT_SHIFTS,
  REPORT_VENDORS,
} = require('../lib/security/shiftReports/helpers.js')

const report = (patch = {}) => ({
  outletId: 'nourish_berawa',
  shift: 'night',
  areas: [{ area: 'parking', notes: 'Clear', photoFileIds: [] }],
  ...patch,
})

describe('validateReportFields', () => {
  test('a report with one area is enough; the optional parts come back empty', () => {
    const result = validateReportFields(report())
    assert.deepEqual(result.areas, [{ area: 'parking', notes: 'Clear', photoFileIds: [] }])
    assert.deepEqual(result.vendorVisits, [])
    assert.deepEqual(result.fireExtinguisher, { notes: '', photoFileIds: [] })
    assert.deepEqual(result.employeeCheck, { notes: '', photoFileIds: [] })
  })

  test('an unknown outlet, shift, area or vendor is rejected', () => {
    assert.throws(() => validateReportFields(report({ outletId: 'the_bakery_kitchen' })), /valid outlet/)
    assert.throws(() => validateReportFields(report({ shift: 'evening' })), /valid shift/)
    assert.throws(() => validateReportFields(report({ areas: [{ area: 'roof', notes: 'x' }] })), /valid area/)
    assert.throws(() => validateReportFields(report({ vendorVisits: [{ vendor: 'ice', notes: 'x' }] })), /valid vendor/)
  })

  test('areas: at least one, each once, each with a photo or a note', () => {
    assert.throws(() => validateReportFields(report({ areas: [] })), /at least one area/)
    assert.throws(
      () => validateReportFields(report({ areas: [{ area: 'parking', notes: 'a' }, { area: 'parking', notes: 'b' }] })),
      /only be reported once/,
    )
    assert.throws(() => validateReportFields(report({ areas: [{ area: 'parking', notes: '  ' }] })), /photo or a note/)
    assert.equal(validateReportFields(report({ areas: [{ area: 'parking', photoFileIds: ['f1'] }] })).areas.length, 1)
  })

  test('an "other" vendor needs its name, and only "other" keeps one', () => {
    assert.throws(() => validateReportFields(report({ vendorVisits: [{ vendor: 'other', notes: 'x' }] })), /which vendor/)
    const { vendorVisits } = validateReportFields(
      report({
        vendorVisits: [
          { vendor: 'other', otherVendor: ' Ice ', notes: 'x' },
          { vendor: 'gas', otherVendor: 'stale', notes: 'x' },
        ],
      }),
    )
    assert.deepEqual(vendorVisits.map((row) => row.otherVendor), ['Ice', ''])
  })

  test('malformed photo ids and too many photos are rejected', () => {
    assert.throws(() => validateReportFields(report({ employeeCheck: { photoFileIds: ['a/b'] } })), /file ids/)
    const tooMany = Array.from({ length: MAX_SECTION_PHOTOS + 1 }, (_, i) => `f${i}`)
    assert.throws(() => validateReportFields(report({ fireExtinguisher: { photoFileIds: tooMany } })), /at most/)
  })
})

test('every option the server accepts has a label in the client mirror', () => {
  const client = readFileSync(
    new URL('../../src/features/security/shiftReports/securityShiftReportFormat.ts', import.meta.url),
    'utf8',
  )
  const listed = (name) =>
    [...client.match(new RegExp(`${name}[^=]*= \\[([^\\]]*)`))[1].matchAll(/'(\w+)'/g)].map((m) => m[1])
  const labelKeys = (name) => [
    ...client.match(new RegExp(`${name}[^=]*= \\{([^}]*)\\}`))[1].matchAll(/^\s*(\w+):/gm),
  ].map((m) => m[1])
  assert.deepEqual(listed('REPORT_OUTLET_IDS'), [...REPORT_OUTLETS])
  assert.deepEqual(labelKeys('SHIFT_LABELS'), [...REPORT_SHIFTS])
  assert.deepEqual(labelKeys('AREA_LABELS'), [...REPORT_AREAS])
  assert.deepEqual(labelKeys('VENDOR_LABELS'), [...REPORT_VENDORS])
  assert.equal(Number(client.match(/MAX_SECTION_PHOTOS = (\d+)/)[1]), MAX_SECTION_PHOTOS)
})
