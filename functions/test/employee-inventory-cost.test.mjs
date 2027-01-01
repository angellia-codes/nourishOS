import test from 'node:test'
import assert from 'node:assert/strict'
import { buildEmployeeCostRows } from '../../src/features/hr/reports/utils/employeeInventoryCost.ts'

const issue = (over) => ({
  itemId: 'shirt', movementType: 'issue', quantityDelta: -1, unitCost: 100, totalCost: -100,
  outletId: 'hr_store', issuedToEmployeeId: 'a', issuedToEmployeeName: 'Ayu', issuedToDepartmentId: 'bar',
  createdAt: '2026-11-05T02:00:00.000Z', ...over,
})
const employees = [{ id: 'a', outletId: 'uluwatu' }, { id: 'b', outletId: 'bakery' }]
const movements = [
  issue({}),
  issue({ itemId: 'hat', quantityDelta: -2, totalCost: -50, createdAt: '2026-12-05T02:00:00.000Z', issuedToDepartmentId: 'kitchen' }),
  issue({ issuedToEmployeeId: 'b', issuedToEmployeeName: 'Budi', quantityDelta: -3, totalCost: -300 }),
  issue({ isVoided: true, totalCost: -9999 }),
  issue({ movementType: 'transferOut', issuedToEmployeeId: null, issuedToEmployeeName: null }),
  issue({ movementType: 'receive', issuedToEmployeeId: null, quantityDelta: 5, totalCost: 500 }),
]

test('one row per employee, highest cost first, voided and non-employee entries left out', () => {
  const rows = buildEmployeeCostRows(movements, employees)
  assert.deepEqual(rows.map((r) => [r.employeeName, r.quantity, r.totalCost]), [['Budi', 3, 300], ['Ayu', 3, 150]])
  assert.equal(rows[1].departmentId, 'kitchen')
  assert.deepEqual(rows[1].issues.map((i) => i.itemId), ['hat', 'shirt'])
})

test("outlet filter uses the employee's outlet, not the HR Store", () => {
  assert.deepEqual(buildEmployeeCostRows(movements, employees, { outletId: 'uluwatu' }).map((r) => r.employeeId), ['a'])
})

test('name, item and month filters narrow the totals', () => {
  assert.deepEqual(buildEmployeeCostRows(movements, employees, { search: ' AY ' }).map((r) => r.employeeId), ['a'])
  assert.equal(buildEmployeeCostRows(movements, employees, { itemId: 'hat' })[0].totalCost, 50)
  assert.deepEqual(buildEmployeeCostRows(movements, employees, { periodMonth: '2026-12' }).map((r) => r.totalCost), [50])
})

test('someone missing from the roster still appears, with no outlet', () => {
  assert.equal(buildEmployeeCostRows(movements, [])[0].outletId, null)
})
