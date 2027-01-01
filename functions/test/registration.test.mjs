// Registration's pure half — functions/src/auth/registration.ts. No emulator.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { roleForPosition, nameOptions } = require('../lib/auth/registration.js')
const { OUTLET_DEPARTMENTS, ROLE_PERMISSIONS } = require('../lib/lib/organization.js')
const { positionsFor } = require('../lib/lib/positions.js')

test('every position the form offers resolves to a role with permissions', () => {
  let checked = 0
  for (const [outlet, departments] of Object.entries(OUTLET_DEPARTMENTS)) {
    for (const department of departments) {
      for (const position of positionsFor(outlet, department)) {
        const role = roleForPosition(outlet, department, position)
        assert.ok(ROLE_PERMISSIONS[role], `${outlet}/${department}/${position} -> ${role}`)
        checked += 1
      }
    }
  }
  assert.ok(checked > 50)
})

test('trainees and daily workers get rank and file, never a leader role', () => {
  assert.equal(roleForPosition('nourish_ungasan', 'fb_service', 'trainee'), 'waiter')
  assert.equal(roleForPosition('nourish_ungasan', 'kitchen', 'dailyWorker'), 'cookHelper')
  assert.equal(roleForPosition('the_bakery_kitchen', 'kitchen', 'dailyWorker'), 'cookBaker')
  assert.equal(roleForPosition('boh_nourish_group', 'driver', 'trainee'), null)
})

test('names are sorted, and only shared names show the employee number', () => {
  const options = nameOptions([
    { id: 'c', fullName: 'I Made Budi', employeeNumber: 'N-0003' },
    { id: 'a', fullName: 'Ayu', employeeNumber: 'N-0001' },
    { id: 'b', fullName: 'I made budi ', employeeNumber: 'N-0002' },
  ])
  assert.deepEqual(options[0], { employeeId: 'a', label: 'Ayu' })
  assert.deepEqual(options.slice(1).map((o) => o.label).sort(), ['I Made Budi (N-0003)', 'I made budi (N-0002)'])
})
