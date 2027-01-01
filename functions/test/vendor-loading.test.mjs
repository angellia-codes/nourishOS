// Pins what a Vendor Loading Assist record must contain.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT ?? 'demo-nourishos'
const { validateLoadingId, validateVendorLoading, validateVendorOut } = require('../lib/security/vendorLoading/helpers.js')

const loading = (patch = {}) => ({
  outletId: 'nourish_berawa',
  vendor: 'gas',
  vendorIn: { notes: ' 4 tanks ', photoFileIds: ['f1'] },
  ...patch,
})

describe('validateVendorLoading', () => {
  test('vendor in is enough; vendor out comes back null', () => {
    assert.deepEqual(validateVendorLoading(loading()), {
      outletId: 'nourish_berawa',
      vendor: 'gas',
      otherVendor: '',
      vendorIn: { notes: '4 tanks', photoFileIds: ['f1'] },
      vendorOut: null,
    })
  })

  test('each step needs a photo; a note is not enough', () => {
    assert.throws(() => validateVendorLoading(loading({ vendorIn: { notes: 'x' } })), /photo for vendor in/)
    assert.throws(() => validateVendorLoading(loading({ vendorOut: { notes: 'x' } })), /photo for vendor out/)
    assert.throws(() => validateVendorOut(undefined), /photo for vendor out/)
    assert.deepEqual(validateVendorOut({ photoFileIds: ['f2'] }), { notes: '', photoFileIds: ['f2'] })
  })

  test('the outlet and vendor must be known, and "other" needs its name', () => {
    assert.throws(() => validateVendorLoading(loading({ outletId: 'x' })), /valid outlet/)
    assert.throws(() => validateVendorLoading(loading({ vendor: 'ice' })), /valid vendor/)
    assert.throws(() => validateVendorLoading(loading({ vendor: 'other' })), /which vendor/)
    assert.equal(validateVendorLoading(loading({ vendor: 'other', otherVendor: ' Ice ' })).otherVendor, 'Ice')
  })
})

test('the id must be one the client could have generated', () => {
  assert.throws(() => validateLoadingId('a/b'), /valid loadingId/)
  assert.equal(validateLoadingId('3f0c2f0e-7f57-4b7c-9a53-0c8f5f0f7f10').length, 36)
})
