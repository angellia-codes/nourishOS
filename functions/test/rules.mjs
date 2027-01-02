/**
 * firestore.rules tests — the read half of RBAC, which is the ONLY thing
 * standing between an outlet manager and another outlet's payroll.
 *
 *   npm run test:rules          # starts the Firestore emulator, runs this, tears down
 *
 * or, against an emulator you already have running:
 *
 *   node --test functions/test/rules.mjs
 *
 * NOT part of `npm test`: this needs the Firestore emulator (and therefore a
 * JVM), where everything in `*.test.mjs` is pure. Hence the bare `.mjs` name —
 * see functions/test/README.md for the two tiers.
 *
 * No dependency, and deliberately not @firebase/rules-unit-testing: the
 * Firestore emulator accepts an UNSIGNED JWT as a bearer token, so custom
 * claims ({role, departmentId, outletId} — the ones syncUserClaims.ts keeps in
 * sync) can be minted here directly. That means no Auth emulator either, which
 * matters on a low-RAM machine. `Authorization: Bearer owner` bypasses rules
 * and is how the fixtures are seeded; any other bearer token IS rules-enforced,
 * so a denied read comes back 403 and an allowed-but-missing one comes back
 * 404. Same REST approach every emulator script in this folder already uses.
 *
 * Two layers, and they are not interchangeable:
 *
 *   `get`  — the rule is evaluated against the DOCUMENT.
 *   `list` — the rule is evaluated against the QUERY. `resource.data.x == y`
 *            has to be PROVABLE from the query's own constraints, so a query
 *            that omits the constraint is denied outright rather than
 *            returning the subset that would have passed.
 *
 * Every list test below issues the query a service function in src/ actually
 * sends, because the thing worth knowing is not whether a rule CAN be
 * satisfied but whether this app's own query satisfies it. Each also asserts
 * the unconstrained form is still denied — that pairing is what stops a
 * service from quietly dropping a filter later.
 */
import { describe, test, before } from 'node:test'
import assert from 'node:assert/strict'

const PROJECT = process.env.GCLOUD_PROJECT ?? 'demo-nourishos'
const HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080'
const BASE = `http://${HOST}/v1/projects/${PROJECT}/databases/(default)/documents`
const ADMIN = `http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`

// ---------------------------------------------------------------------------
// REST plumbing
// ---------------------------------------------------------------------------

const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')

/** An unsigned token carrying the claims firestore.rules reads. */
function mintToken(uid, claims) {
  const now = Math.floor(Date.now() / 1000)
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    iss: `https://securetoken.google.com/${PROJECT}`,
    aud: PROJECT,
    auth_time: now,
    user_id: uid,
    sub: uid,
    iat: now,
    exp: now + 3600,
    firebase: { identities: {}, sign_in_provider: 'custom' },
    ...claims,
  })}.`
}

function toValue(value) {
  if (value === null) return { nullValue: null }
  if (typeof value === 'boolean') return { booleanValue: value }
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value }
  }
  if (typeof value === 'string') return { stringValue: value }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toValue) } }
  return { mapValue: { fields: toFields(value) } }
}

const toFields = (data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toValue(v)]))

async function request(method, path, token, body) {
  const response = await fetch(`${BASE}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  return response.status
}

/** Seeds through the owner token, which bypasses rules entirely. */
async function seed(path, data) {
  const status = await request('PATCH', path, 'owner', { fields: toFields(data) })
  if (status !== 200) throw new Error(`seeding ${path} failed with ${status}`)
}

const read = (user, path) => request('GET', path, user.token)
const write = (user, path) => request('PATCH', path, user.token, { fields: toFields({ tampered: true }) })

// --- list (query) evaluation ----------------------------------------------
//
// A `list` is NOT a batch of `get`s. Firestore evaluates the rule against the
// QUERY, so `resource.data.x == y` has to be PROVABLE from the query's own
// constraints — a query that omits the constraint is denied outright rather
// than returning the subset that would have passed. That is why several rules
// in firestore.rules are shaped the way they are (payslips' isIssued as a
// boolean, announcements' audienceUids as an array), and it is the single
// easiest thing to get wrong when writing a service function.

const eq = (field, value) => ({ fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: toValue(value) } })
const arrayContains = (field, value) => ({
  fieldFilter: { field: { fieldPath: field }, op: 'ARRAY_CONTAINS', value: toValue(value) },
})

/** Mirrors what subscribeToCollection/queryDocuments send for a given constraint list. */
async function list(user, collectionId, { filters = [], orderBy = [] } = {}) {
  const structuredQuery = { from: [{ collectionId }] }
  if (filters.length === 1) structuredQuery.where = filters[0]
  else if (filters.length > 1) structuredQuery.where = { compositeFilter: { op: 'AND', filters } }
  if (orderBy.length) {
    structuredQuery.orderBy = orderBy.map(([fieldPath, direction = 'ASCENDING']) => ({
      field: { fieldPath },
      direction,
    }))
  }
  const response = await fetch(`${BASE}:runQuery`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery }),
  })
  return response.status
}

async function assertListAllowed(user, collectionId, query, note = '') {
  const status = await list(user, collectionId, query)
  assert.equal(status, 200, `${user.label} should be able to LIST ${collectionId}${note ? ` — ${note}` : ''}`)
}

async function assertListDenied(user, collectionId, query, note = '') {
  const status = await list(user, collectionId, query)
  assert.equal(status, 403, `${user.label} must NOT be able to LIST ${collectionId}${note ? ` — ${note}` : ''}`)
}

/**
 * 200 = allowed and the document exists. 403 = denied by rules. A 404 would
 * mean the rule allowed the read but the fixture is missing, which is a broken
 * test rather than a passing one — so it is called out rather than folded in.
 */
async function assertAllowed(user, path) {
  const status = await read(user, path)
  if (status === 404) assert.fail(`${user.label} -> ${path}: rule allowed it but the fixture is missing (404)`)
  assert.equal(status, 200, `${user.label} should READ ${path}`)
}

async function assertDenied(user, path) {
  const status = await read(user, path)
  if (status === 404) assert.fail(`${user.label} -> ${path}: got 404, so the fixture is missing and this proves nothing`)
  assert.equal(status, 403, `${user.label} must NOT read ${path}`)
}

// ---------------------------------------------------------------------------
// The cast. Claims mirror what syncUserClaims.ts writes.
// ---------------------------------------------------------------------------

const user = (label, uid, role, departmentId, outletId) => ({
  label,
  uid,
  token: mintToken(uid, { role, departmentId, outletId }),
})

const HR = user('hrManager', 'uid-hr', 'hrManager', 'human_resources', 'boh_nourish_group')
const GM = user('generalManager', 'uid-gm', 'generalManager', 'admin_general', 'boh_nourish_group')
const DIRECTOR = user('director', 'uid-dir', 'director', 'admin_general', 'boh_nourish_group')
const SUPER = user('superAdmin', 'uid-sa', 'superAdmin', 'admin_general', 'boh_nourish_group')
const FINANCE = user('finance', 'uid-fin', 'finance', 'finance_accounting', 'boh_nourish_group')
const ENGINEERING = user('engineering', 'uid-eng', 'engineering', 'engineering_pomec', 'boh_nourish_group')
// Two kitchen leaders at different outlets, and a bar leader at the same outlet
// as the first — between them they separate outlet scoping from department
// scoping, which several rules use for different things.
const KITCHEN_ULU = user('headChef@uluwatu', 'uid-kl-ulu', 'headChef', 'kitchen', 'nourish_uluwatu')
const KITCHEN_UNG = user('headChef@ungasan', 'uid-kl-ung', 'headChef', 'kitchen', 'nourish_ungasan')
const BAR_ULU = user('barManager@uluwatu', 'uid-bl-ulu', 'barManager', 'bar', 'nourish_uluwatu')
const GUARD = user('securityGuard', 'uid-guard', 'securityGuard', 'security', 'nourish_uluwatu')
const STAFF = user('staff', 'uid-staff', 'staff', 'kitchen', 'nourish_uluwatu')
const SUBJECT = user('the disciplined employee', 'uid-subject', 'staff', 'kitchen', 'nourish_uluwatu')

// ---------------------------------------------------------------------------

before(async () => {
  let reachable = false
  try {
    reachable = (await fetch(`http://${HOST}/`)).status < 500
  } catch {
    reachable = false
  }
  assert.ok(
    reachable,
    `No Firestore emulator on ${HOST}. Start one with:\n` +
      `  firebase emulators:start --only firestore --project ${PROJECT}\n` +
      `(or run the whole thing through \`npm run test:rules\`)`,
  )

  // Wipe first: these fixtures are fixed ids, so a previous run's leftovers
  // would silently satisfy assertions the current rules no longer allow.
  await fetch(ADMIN, { method: 'DELETE' })

  await Promise.all([
    // --- Payroll -----------------------------------------------------------
    seed('payslips/issued', { isIssued: true, employeeId: 'emp-cook', takeHomePay: 7210874 }),
    seed('payslips/draft', { isIssued: false, employeeId: 'emp-cook', takeHomePay: 7210874 }),
    seed('payrollBatches/b1', { period: '2026-07', status: 'draft' }),

    // --- Attendance --------------------------------------------------------
    seed('attendanceRecords/approved-ulu', {
      isApproved: true,
      outletIdSnapshot: 'nourish_uluwatu',
      periodId: '2026-07',
    }),
    seed('attendanceRecords/pending-ulu', {
      isApproved: false,
      outletIdSnapshot: 'nourish_uluwatu',
      periodId: '2026-07',
    }),
    seed('attendanceRecords/approved-ung', {
      isApproved: true,
      outletIdSnapshot: 'nourish_ungasan',
      periodId: '2026-07',
    }),
    seed('attendancePeriods/2026-07', { period: '2026-07', status: 'approved' }),

    // --- Announcements (audience resolved to uids at publish time) ---------
    seed('announcements/published', {
      audienceUids: ['uid-staff', 'uid-kl-ulu'],
      createdBy: 'uid-hr',
      status: 'published',
      publishedAt: '2026-08-20T00:00:00Z',
    }),
    seed('announcements/draft', { audienceUids: [], createdBy: 'uid-hr', status: 'draft' }),

    // --- Appraisal v2 ------------------------------------------------------
    seed('appraisals/on-a-cook', { employeeId: 'emp-cook', employeeDepartmentId: 'kitchen' }),
    seed('appraisals/on-a-cashier', {
      employeeId: 'emp-cashier',
      employeeDepartmentId: 'cashier',
      primaryScorerRoleId: 'finance',
      status: 'draft',
      dueDate: '2026-12-23',
    }),
    seed('appraisals/on-a-cook/confidential/recommendation', { employeeId: 'emp-cook', finalScore: 52 }),
    seed('appraisals/on-the-hr-manager', { employeeId: 'emp-hr-manager', employeeDepartmentId: 'human_resources' }),
    seed('appraisals/on-the-hr-manager/confidential/recommendation', { employeeId: 'emp-hr-manager', finalScore: 48 }),
    seed('appraisals/on-the-gm', { employeeId: 'emp-gm', employeeDepartmentId: 'admin_general' }),
    seed('appraisals/on-the-gm/confidential/recommendation', { employeeId: 'emp-gm', finalScore: 41 }),
    // The self-exclusion resolves the reader's own employeeId through users/{uid}.
    // HR is linked; the GM deliberately is not — see the test that pins the gap.
    seed('users/uid-hr', { uid: 'uid-hr', roleId: 'hrManager', status: 'active', employeeId: 'emp-hr-manager' }),
    seed('users/uid-gm', { uid: 'uid-gm', roleId: 'generalManager', status: 'active' }),

    // --- Employee Communication -------------------------------------------
    seed('disciplinaryActions/released', {
      departmentId: 'kitchen',
      employeeUid: 'uid-subject',
      releasedToEmployee: true,
    }),
    seed('disciplinaryActions/unreleased', {
      departmentId: 'kitchen',
      employeeUid: 'uid-subject',
      releasedToEmployee: false,
    }),

    // --- Employees ---------------------------------------------------------
    seed('employees/emp-cook', { departmentId: 'kitchen', outletId: 'nourish_uluwatu', fullName: 'A Cook' }),
    seed('employees/emp-cook/compensation/current', { basicSalary: 18500000 }),

    // --- Recruitment -------------------------------------------------------
    seed('candidates/c1', { fullName: 'Rina Putri', stage: 'interview' }),
    seed('candidates/c1/confidential/application', { criminalHistory: false, previousSalary: 4500000 }),
    seed('discResults/c1', { dominance: 40, influence: 20 }),

    // --- Offboarding -------------------------------------------------------
    seed('exitInterviews/x1', { employeeId: 'emp-cook', reasonForLeaving: 'relocation' }),

    // --- HR Inventory ------------------------------------------------------
    seed('hrInventoryItems/tshirt', { name: 'T-shirt Nourish White', hasSizes: true, unitCost: 127680 }),
    seed('hrStockLevels/tshirt__hr_store__XS', { itemId: 'tshirt', outletId: 'hr_store', quantityOnHand: 99 }),
    seed('hrStockMovements/m-hr-store', {
      itemId: 'tshirt',
      outletId: 'hr_store',
      quantityDelta: 34,
      issuedToEmployeeName: null,
      createdAt: '2026-09-08T08:00:00Z',
    }),
    seed('hrStockMovements/m-transfer-in-ulu', {
      itemId: 'tshirt',
      outletId: 'nourish_uluwatu',
      quantityDelta: 5,
      issuedToEmployeeName: 'A Cook',
      createdAt: '2026-09-08T09:00:00Z',
    }),

    // --- Security shift reports --------------------------------------------
    seed('roles/securityGuard', { permissions: ['security.read', 'securityShiftReports.read'] }),
    seed('roles/hrManager', { permissions: ['securityShiftReports.submit'] }),
    seed('vendorLoadings/v1', { outletId: 'nourish_uluwatu', vendor: 'gas', isArchived: false }),
    seed('securityShiftReports/r1', { outletId: 'nourish_uluwatu', shift: 'night', isArchived: false }),

    // --- Equipment ---------------------------------------------------------
    seed('equipment/at-uluwatu', { outletId: 'nourish_uluwatu', assetCode: 'NUL-REF-001' }),
    seed('equipment/at-ungasan', { outletId: 'nourish_ungasan', assetCode: 'NUN-REF-001' }),

    // --- Nourish's Bible ---------------------------------------------------
    seed('systemSettings/bibleEdition', { currentEditionId: 'e1' }),
    seed('bibleEditions/e1', { editionNumber: 1, items: [], categories: [] }),
    seed('bibleOutletMenus/nourish_uluwatu', { soldItemIds: ['KIT-001'] }),
    seed('bibleMenuItems/KIT-001', { itemCode: 'KIT-001', owner: 'kitchen', name: 'EGGS ANY WAY' }),
    seed('bibleMenuCategories/all-day-breakfast', { owner: 'kitchen', label: 'All Day Breakfast' }),
    seed('bibleContent/grooming-foh', { kind: 'grooming', scope: 'frontOfHouse' }),

    // --- 1% Better Every Day -----------------------------------------------
    seed('dailyImprovements/2027-01-01', { date: '2027-01-01', isArchived: false }),

    // --- Own-record collections -------------------------------------------
    seed('notifications/for-staff', { recipientUid: 'uid-staff', title: 'x' }),
    seed('pushDevices/d1', { uid: 'uid-staff', token: 't' }),
    seed('communicationSettings/uid-staff', { whatsappEnabled: true }),

    // --- A collection with no rules block at all --------------------------
    seed('outlets/o1', { name: 'Nourish Uluwatu' }),
  ])
})

// ---------------------------------------------------------------------------
// The architectural invariant
// ---------------------------------------------------------------------------

describe('every collection is write-denied (ARCHITECTURE.md — clients read, actions write)', () => {
  const PATHS = [
    'payslips/issued',
    'attendanceRecords/approved-ulu',
    'appraisals/on-a-cook',
    'appraisals/on-a-cook/confidential/recommendation',
    'disciplinaryActions/released',
    'employees/emp-cook',
    'employees/emp-cook/compensation/current',
    'hrInventoryItems/tshirt',
    'hrStockLevels/tshirt__hr_store__XS',
    'hrStockMovements/m-hr-store',
    'candidates/c1',
    'candidates/c1/confidential/application',
    'discResults/c1',
    'exitInterviews/x1',
    'equipment/at-uluwatu',
    'securityShiftReports/r1',
    'vendorLoadings/v1',
    'systemSettings/bibleEdition',
    'bibleEditions/e1',
    'bibleOutletMenus/nourish_uluwatu',
    'bibleMenuItems/KIT-001',
    'bibleMenuCategories/all-day-breakfast',
    'bibleContent/grooming-foh',
    'dailyImprovements/2027-01-01',
    'notifications/for-staff',
    'pushDevices/d1',
    'communicationSettings/uid-staff',
  ]

  for (const path of PATHS) {
    test(`superAdmin cannot write ${path}`, async () => {
      // superAdmin bypasses requirePermission in the callables (rbac.ts), but
      // it has no write path through the rules — the Admin SDK is the only
      // writer, full stop. If this ever passes, the layering is broken.
      assert.equal(await write(SUPER, path), 403)
    })
  }

  test('nor can an ordinary user', async () => {
    assert.equal(await write(STAFF, 'notifications/for-staff'), 403)
    assert.equal(await write(KITCHEN_ULU, 'employees/emp-cook'), 403)
  })
})

describe('an unruled collection falls through to deny-all, it does not fall open', () => {
  // `outlets` has no rules block (outlets are a hardcoded constant, not a
  // collection). The failure mode is an empty list, not a security hole —
  // which is exactly why `npm run check` looks for this statically.
  test('superAdmin cannot read outlets/o1', async () => {
    await assertDenied(SUPER, 'outlets/o1')
  })
})

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

describe('payslips — readable only once the batch is approved (§8)', () => {
  test('HR reads an issued payslip', async () => {
    await assertAllowed(HR, 'payslips/issued')
  })

  test('HR cannot read an UNissued payslip', async () => {
    // isIssued is stamped by the approval-resolved handler. Before that the
    // figure may still be rejected or corrected, so nobody sees it.
    await assertDenied(HR, 'payslips/draft')
  })

  test('Finance and the executives read issued payslips', async () => {
    await assertAllowed(FINANCE, 'payslips/issued')
    await assertAllowed(GM, 'payslips/issued')
    await assertAllowed(DIRECTOR, 'payslips/issued')
  })

  test('an outlet leader cannot — payroll visibility is HQ-only in v1', async () => {
    await assertDenied(KITCHEN_ULU, 'payslips/issued')
    await assertDenied(STAFF, 'payslips/issued')
  })

  test('batches are readable at any status, unlike payslips', async () => {
    // The batch holds totals and the reconciliation report, no per-person net
    // pay, and HR has to reload a draft's preview.
    await assertAllowed(HR, 'payrollBatches/b1')
    await assertDenied(KITCHEN_ULU, 'payrollBatches/b1')
  })
})

describe('attendanceRecords — approved AND in scope (attendance.md §8)', () => {
  test('HR reads an approved record at any outlet', async () => {
    await assertAllowed(HR, 'attendanceRecords/approved-ulu')
    await assertAllowed(HR, 'attendanceRecords/approved-ung')
  })

  test('nobody reads an unapproved record, not even HR', async () => {
    await assertDenied(HR, 'attendanceRecords/pending-ulu')
    await assertDenied(KITCHEN_ULU, 'attendanceRecords/pending-ulu')
  })

  test('a department head reads their OWN outlet only', async () => {
    await assertAllowed(KITCHEN_ULU, 'attendanceRecords/approved-ulu')
    await assertDenied(KITCHEN_ULU, 'attendanceRecords/approved-ung')
  })

  test('rank-and-file staff read none of it', async () => {
    await assertDenied(STAFF, 'attendanceRecords/approved-ulu')
  })

  test('periods are company-wide, so a leader sees the metadata', async () => {
    await assertAllowed(KITCHEN_ULU, 'attendancePeriods/2026-07')
    await assertDenied(STAFF, 'attendancePeriods/2026-07')
  })
})

// ---------------------------------------------------------------------------
// Confidentiality
// ---------------------------------------------------------------------------

describe('appraisals — HR, or a department head over their own department', () => {
  test('HR and the executives read any appraisal', async () => {
    await assertAllowed(HR, 'appraisals/on-a-cook')
    await assertAllowed(GM, 'appraisals/on-a-cook')
  })

  test('a department head reads their own department', async () => {
    await assertAllowed(KITCHEN_ULU, 'appraisals/on-a-cook')
  })

  test('a department head from another department does not', async () => {
    // Scoped by DEPARTMENT here, not outlet — the Ungasan kitchen leader can
    // read it and the Uluwatu bar leader cannot, same outlet notwithstanding.
    await assertAllowed(KITCHEN_UNG, 'appraisals/on-a-cook')
    await assertDenied(BAR_ULU, 'appraisals/on-a-cook')
  })

  test('the subject has no self-read branch (§10 excludes them)', async () => {
    await assertDenied(STAFF, 'appraisals/on-a-cook')
  })
})

describe('appraisals — the role-based primary scorer (2026-09-24)', () => {
  test('the scoring role reads it from outside the subject department', async () => {
    // Chief Accountant (finance) scores Cashier staff, a different department.
    await assertAllowed(FINANCE, 'appraisals/on-a-cashier')
    await assertDenied(BAR_ULU, 'appraisals/on-a-cashier')
  })

  test("the dashboard's scorer query is allowed only when scoped to the caller's own role", async () => {
    const due = { orderBy: [['dueDate']] }
    await assertListAllowed(FINANCE, 'appraisals', {
      filters: [eq('primaryScorerRoleId', 'finance'), eq('status', 'draft')],
      ...due,
    })
    await assertListDenied(FINANCE, 'appraisals', { filters: [eq('status', 'draft')], ...due }, 'no role scope')
    await assertListDenied(BAR_ULU, 'appraisals', {
      filters: [eq('primaryScorerRoleId', 'finance'), eq('status', 'draft')],
      ...due,
    })
  })

  test("HR's and GM's unscoped due-list query is allowed", async () => {
    await assertListAllowed(HR, 'appraisals', { filters: [eq('status', 'draft')], orderBy: [['dueDate']] })
    await assertListAllowed(GM, 'appraisals', { filters: [eq('status', 'draft')], orderBy: [['dueDate']] })
  })
})

describe('appraisals/{id}/confidential — the self-exclusion (§2.6)', () => {
  test('HR reads the recommendation on someone else’s appraisal', async () => {
    await assertAllowed(HR, 'appraisals/on-a-cook/confidential/recommendation')
  })

  test('HR CANNOT read the recommendation on their own appraisal', async () => {
    // The guarantee the whole feature rests on: hrManager holds
    // appraisals.readRecommendation and is also an appraisal subject.
    // Resolved through users/uid-hr.employeeId == the doc's employeeId.
    await assertDenied(HR, 'appraisals/on-the-hr-manager/confidential/recommendation')
  })

  test('...while still reading the parent appraisal document itself', async () => {
    // Only the recommendation is withheld, not the appraisal.
    await assertAllowed(HR, 'appraisals/on-the-hr-manager')
  })

  test('a department head is not in the audience at all', async () => {
    await assertDenied(KITCHEN_ULU, 'appraisals/on-a-cook/confidential/recommendation')
    await assertDenied(STAFF, 'appraisals/on-a-cook/confidential/recommendation')
  })

  test('KNOWN GAP: the exclusion is inert for a user with no employeeId link', async () => {
    // users/uid-gm has no employeeId, so the rule's `'employeeId' in ...` test
    // is false and the GM reads the recommendation on their own appraisal.
    // Nothing in this codebase populates users/{uid}.employeeId yet (root
    // CLAUDE.md names this gap for Appraisal v2 and Employee Communication
    // alike), so TODAY this is the live behaviour for everyone. This test
    // pins the gap rather than the intent — when account linking ships, it
    // should flip to assertDenied and that is the signal it worked.
    await assertAllowed(GM, 'appraisals/on-the-gm/confidential/recommendation')
  })
})

describe('disciplinaryActions — three self-contained branches (§5.4/§5.5)', () => {
  test('HR and the executives read every record', async () => {
    await assertAllowed(HR, 'disciplinaryActions/released')
    await assertAllowed(GM, 'disciplinaryActions/unreleased')
  })

  test('a department head reads their own department', async () => {
    await assertAllowed(KITCHEN_ULU, 'disciplinaryActions/released')
  })

  test('a department head from another department does not', async () => {
    await assertDenied(BAR_ULU, 'disciplinaryActions/released')
  })

  test('the employee reads their own record once it is released', async () => {
    await assertAllowed(SUBJECT, 'disciplinaryActions/released')
  })

  test('the employee CANNOT read it before the GM signs', async () => {
    await assertDenied(SUBJECT, 'disciplinaryActions/unreleased')
  })

  test('another employee reads neither', async () => {
    await assertDenied(STAFF, 'disciplinaryActions/released')
    await assertDenied(STAFF, 'disciplinaryActions/unreleased')
  })
})

describe('candidates — the confidential split is narrower than the parent', () => {
  test('HR and above read the candidate record', async () => {
    await assertAllowed(HR, 'candidates/c1')
    await assertAllowed(GM, 'candidates/c1')
  })

  test('only HR reads F010’s health/criminal/salary answers', async () => {
    await assertAllowed(HR, 'candidates/c1/confidential/application')
    // The GM reads the candidate but not this — rules gate documents, not
    // fields, which is the whole reason for the subcollection.
    await assertDenied(GM, 'candidates/c1/confidential/application')
    await assertDenied(DIRECTOR, 'candidates/c1/confidential/application')
  })

  test('a leader sees neither — they see the vacancy, not the applicants', async () => {
    await assertDenied(KITCHEN_ULU, 'candidates/c1')
    await assertDenied(KITCHEN_ULU, 'candidates/c1/confidential/application')
  })

  test('DISC results are HR-and-above, and never client-written', async () => {
    await assertAllowed(HR, 'discResults/c1')
    await assertAllowed(DIRECTOR, 'discResults/c1')
    await assertDenied(KITCHEN_ULU, 'discResults/c1')
    assert.equal(await write(HR, 'discResults/c1'), 403, 'a candidate must not be able to post their own score')
  })
})

describe('exitInterviews — hrManager/superAdmin, deliberately NOT the executives', () => {
  test('HR reads an exit interview', async () => {
    await assertAllowed(HR, 'exitInterviews/x1')
    await assertAllowed(SUPER, 'exitInterviews/x1')
  })

  test('the GM and Director do not — they get rollups instead', async () => {
    // exit-interview.md §4: the §6 minimum-N safeguard has to be enforced
    // server-side, which a read rule cannot do, so GM/Director go through
    // getExitInterviewInsights. Narrower than every other HR collection.
    await assertDenied(GM, 'exitInterviews/x1')
    await assertDenied(DIRECTOR, 'exitInterviews/x1')
  })
})

describe('employees — department-scoped, with compensation split out', () => {
  test('HR reads any employee', async () => {
    await assertAllowed(HR, 'employees/emp-cook')
  })

  test('a department head reads their own department', async () => {
    await assertAllowed(KITCHEN_ULU, 'employees/emp-cook')
    await assertDenied(BAR_ULU, 'employees/emp-cook')
    await assertDenied(KITCHEN_UNG, 'employees/emp-cook')
  })

  test('staff read no employee records', async () => {
    await assertDenied(STAFF, 'employees/emp-cook')
  })

  test('compensation is hrManager/superAdmin only — not the GM, not the leader', async () => {
    // The parent rule cannot hide individual fields, hence the subcollection.
    await assertAllowed(HR, 'employees/emp-cook/compensation/current')
    await assertDenied(GM, 'employees/emp-cook/compensation/current')
    await assertDenied(DIRECTOR, 'employees/emp-cook/compensation/current')
    await assertDenied(KITCHEN_ULU, 'employees/emp-cook/compensation/current')
  })
})

// ---------------------------------------------------------------------------
// Outlet scoping
// ---------------------------------------------------------------------------

describe('HR Inventory — open catalog and levels, HR-only movement ledger', () => {
  test('the item master and stock levels are readable by any signed-in user', async () => {
    // Deliberately open: an outlet leader has to see what stock exists before
    // asking for it. Unit cost lives on the item, so cost is already public.
    await assertAllowed(STAFF, 'hrInventoryItems/tshirt')
    await assertAllowed(KITCHEN_ULU, 'hrStockLevels/tshirt__hr_store__XS')
  })

  test('the movement ledger is HR/GM/Director/superAdmin only', async () => {
    await assertAllowed(HR, 'hrStockMovements/m-hr-store')
    await assertAllowed(GM, 'hrStockMovements/m-hr-store')
    await assertAllowed(DIRECTOR, 'hrStockMovements/m-hr-store')
    await assertAllowed(SUPER, 'hrStockMovements/m-hr-store')
  })

  test('an outlet leader who CAN record a movement still cannot read one back', async () => {
    // headChef/barManager hold hrInventory.record via the LEADER tier, so they
    // receive and issue stock daily — the ledger carries issuedToEmployeeName,
    // which is the half that stays with HR. Confirmed product decision
    // 2026-09-08, not an oversight; the UI says so rather than rendering empty.
    await assertDenied(KITCHEN_ULU, 'hrStockMovements/m-hr-store')
    await assertDenied(BAR_ULU, 'hrStockMovements/m-hr-store')
    await assertDenied(STAFF, 'hrStockMovements/m-hr-store')
  })

  test('a leader cannot read even a row stamped with their own outlet', async () => {
    // This is what the removed department-head branch used to allow, and only
    // ever on a `get`. Pinning it stops the branch being reintroduced by
    // reflex the next time someone reads the rule and assumes it is a bug.
    await assertDenied(KITCHEN_ULU, 'hrStockMovements/m-transfer-in-ulu')
  })

  test('the ledger query src/ actually sends is allowed for HR and denied for a leader', async () => {
    // subscribeToStockMovements: where(itemId) + orderBy(createdAt desc).
    // It carries no outlet constraint, which is exactly why the old
    // department-head clause could never be proven and denied the whole query.
    const byItem = { filters: [eq('itemId', 'tshirt')], orderBy: [['createdAt', 'DESCENDING']] }
    await assertListAllowed(HR, 'hrStockMovements', byItem)
    await assertListDenied(KITCHEN_ULU, 'hrStockMovements', byItem)
  })

  test('the unfiltered ledger sweep behind the Inventory Cost report is HR-only too', async () => {
    await assertListAllowed(HR, 'hrStockMovements', {})
    await assertListDenied(KITCHEN_ULU, 'hrStockMovements', {})
  })
})

describe('equipment — outlet-scoped for everyone but the elevated set (§6.2 D9)', () => {
  test('Engineering and the executives see every outlet', async () => {
    await assertAllowed(ENGINEERING, 'equipment/at-uluwatu')
    await assertAllowed(ENGINEERING, 'equipment/at-ungasan')
    await assertAllowed(GM, 'equipment/at-ungasan')
    await assertAllowed(SUPER, 'equipment/at-ungasan')
  })

  test('a leader sees their own outlet only (AC #12)', async () => {
    await assertAllowed(KITCHEN_ULU, 'equipment/at-uluwatu')
    await assertDenied(KITCHEN_ULU, 'equipment/at-ungasan')
  })

  test('scoping is by outlet, not role — staff at that outlet can read', async () => {
    await assertAllowed(STAFF, 'equipment/at-uluwatu')
    await assertDenied(STAFF, 'equipment/at-ungasan')
  })

  test('HR is NOT in the elevated set here, so it is outlet-scoped too', async () => {
    // hrManager sits at boh_nourish_group, so both outlet rows deny. Worth
    // pinning because every other HR-sensitive collection reads the other way.
    await assertDenied(HR, 'equipment/at-uluwatu')
    await assertDenied(HR, 'equipment/at-ungasan')
  })
})

describe('1% Better Every Day — open to every signed-in user (one-percent-better.md §3)', () => {
  test('staff open a post and list the newest one, as the dashboard does', async () => {
    for (const reader of [STAFF, KITCHEN_ULU, HR]) {
      await assertAllowed(reader, 'dailyImprovements/2027-01-01')
      await assertListAllowed(reader, 'dailyImprovements', { filters: [eq('isArchived', false)], orderBy: [['date', 'DESCENDING']] })
    }
  })
})

describe("Nourish's Bible — compiled edition open, source collections editor-only (§12)", () => {
  test('any signed-in user reads the edition, its pointer and the outlet ticks', async () => {
    for (const reader of [STAFF, KITCHEN_ULU, HR]) {
      await assertAllowed(reader, 'systemSettings/bibleEdition')
      await assertAllowed(reader, 'bibleEditions/e1')
      await assertAllowed(reader, 'bibleOutletMenus/nourish_uluwatu')
    }
  })

  test('owners and leadership read the source collections', async () => {
    for (const editor of [KITCHEN_ULU, BAR_ULU, HR, GM, SUPER]) {
      await assertAllowed(editor, 'bibleMenuItems/KIT-001')
      await assertAllowed(editor, 'bibleMenuCategories/all-day-breakfast')
      await assertAllowed(editor, 'bibleContent/grooming-foh')
    }
  })

  test('staff and non-owner leaders do not', async () => {
    for (const reader of [STAFF, FINANCE, ENGINEERING]) {
      await assertDenied(reader, 'bibleMenuItems/KIT-001')
      await assertDenied(reader, 'bibleMenuCategories/all-day-breakfast')
      await assertDenied(reader, 'bibleContent/grooming-foh')
    }
  })
})

describe('own-record collections', () => {
  test('a notification is readable only by its recipient', async () => {
    await assertAllowed(STAFF, 'notifications/for-staff')
    await assertDenied(KITCHEN_ULU, 'notifications/for-staff')
    // Not even the executives — there is no isElevated() branch here.
    await assertDenied(SUPER, 'notifications/for-staff')
  })

  test('a push device token is readable by nobody, its owner included', async () => {
    await assertDenied(STAFF, 'pushDevices/d1')
    await assertDenied(SUPER, 'pushDevices/d1')
  })

  test('communication settings are readable only by their owner', async () => {
    await assertAllowed(STAFF, 'communicationSettings/uid-staff')
    await assertDenied(HR, 'communicationSettings/uid-staff')
  })
})

// ---------------------------------------------------------------------------
// list (query) rules
//
// Every query below is the one a service function in src/ actually issues,
// cited by file:line, because the thing worth testing is not whether a rule
// CAN be satisfied but whether the app's own query satisfies it. A `get` test
// passing says nothing here: the rule is evaluated against the query.
// ---------------------------------------------------------------------------

describe('list: payslips — the isIssued filter is load-bearing, not cosmetic', () => {
  test('payrollService.ts:148 — where(isIssued,==,true) + orderBy(period) is allowed', async () => {
    await assertListAllowed(HR, 'payslips', {
      filters: [eq('isIssued', true)],
      orderBy: [['period', 'DESCENDING']],
    })
  })

  test('the same query WITHOUT the filter is denied outright', async () => {
    // Not "returns only the issued ones" — denied. This is the whole reason
    // the rule tests a stored boolean instead of issuedAt != null.
    await assertListDenied(HR, 'payslips', { orderBy: [['period', 'DESCENDING']] })
  })

  test('payrollService.ts:164 — the per-batch query carries it too', async () => {
    await assertListAllowed(HR, 'payslips', { filters: [eq('batchId', 'b1'), eq('isIssued', true)] })
  })

  test('a correct filter does not rescue a caller outside canReadPayroll()', async () => {
    await assertListDenied(KITCHEN_ULU, 'payslips', { filters: [eq('isIssued', true)] })
  })
})

describe('list: attendanceRecords', () => {
  test('attendanceService.ts:85 — periodId + isApproved is allowed for HR', async () => {
    await assertListAllowed(HR, 'attendanceRecords', {
      filters: [eq('periodId', '2026-07'), eq('isApproved', true)],
    })
  })

  test('dropping isApproved denies it, as that service’s own comment warns', async () => {
    await assertListDenied(HR, 'attendanceRecords', { filters: [eq('periodId', '2026-07')] })
  })

  test('a department head is denied by that query — the outlet is not constrained', async () => {
    // The rule's department-head branch needs outletIdSnapshot == the caller's
    // outlet to be PROVABLE. attendanceService.ts:85 never constrains it, so
    // the branch is unreachable by list. Harmless today because both callers
    // (AttendancePeriodDetailPage, AttendanceReportPage) sit under /hr/*,
    // which RoleRoute limits to HR/GM/Director — but the day a leader-facing
    // page reuses that function, it returns nothing.
    await assertListDenied(KITCHEN_ULU, 'attendanceRecords', {
      filters: [eq('periodId', '2026-07'), eq('isApproved', true)],
    })
  })

  test('...and is allowed once the query constrains the outlet too', async () => {
    await assertListAllowed(KITCHEN_ULU, 'attendanceRecords', {
      filters: [
        eq('periodId', '2026-07'),
        eq('isApproved', true),
        eq('outletIdSnapshot', 'nourish_uluwatu'),
      ],
    })
  })
})

describe('list: announcements — audienceUids is what makes the feed provable', () => {
  test('announcementService.ts:64 — array-contains(audienceUids, uid) is allowed', async () => {
    await assertListAllowed(STAFF, 'announcements', {
      filters: [arrayContains('audienceUids', 'uid-staff')],
      orderBy: [['publishedAt', 'DESCENDING']],
    })
  })

  test('an unfiltered feed query is denied for an ordinary reader', async () => {
    await assertListDenied(STAFF, 'announcements', { orderBy: [['publishedAt', 'DESCENDING']] })
  })

  test('announcementService.ts:82 — the author’s own drafts, by createdBy', async () => {
    await assertListAllowed(HR, 'announcements', {
      filters: [eq('createdBy', 'uid-hr')],
      orderBy: [['createdAt', 'DESCENDING']],
    })
  })

  test('...and an elevated reader passes no uid at all, on the isElevated branch', async () => {
    await assertListAllowed(GM, 'announcements', { orderBy: [['createdAt', 'DESCENDING']] })
  })
})

describe('list: disciplinaryActions — one query per readable branch', () => {
  test('scope "all": HR lists the whole register', async () => {
    await assertListAllowed(HR, 'disciplinaryActions', { orderBy: [['createdAt', 'DESCENDING']] })
  })

  test('scope "department": a leader lists their own department', async () => {
    await assertListAllowed(KITCHEN_ULU, 'disciplinaryActions', {
      filters: [eq('departmentId', 'kitchen')],
      orderBy: [['createdAt', 'DESCENDING']],
    })
  })

  test('a leader cannot take the "all" branch', async () => {
    await assertListDenied(KITCHEN_ULU, 'disciplinaryActions', { orderBy: [['createdAt', 'DESCENDING']] })
  })

  test('nor claim another department', async () => {
    await assertListDenied(KITCHEN_ULU, 'disciplinaryActions', { filters: [eq('departmentId', 'bar')] })
  })

  test('scope "employee": employeeUid AND releasedToEmployee, both provable', async () => {
    // employeeCommunicationService.ts — the rule's own-record branch reads
    // `employeeUid == uid && releasedToEmployee == true`, and both halves have
    // to be provable from the query. Filtering on employeeUid alone was denied
    // wholesale, so the employee never saw their own released records; the
    // service now sends both filters.
    await assertListAllowed(SUBJECT, 'disciplinaryActions', {
      filters: [eq('employeeUid', 'uid-subject'), eq('releasedToEmployee', true)],
      orderBy: [['createdAt', 'DESCENDING']],
    })
  })

  test('...and employeeUid alone is still denied, which is why both are sent', async () => {
    await assertListDenied(SUBJECT, 'disciplinaryActions', {
      filters: [eq('employeeUid', 'uid-subject')],
      orderBy: [['createdAt', 'DESCENDING']],
    })
  })

  test('an employee cannot list someone else’s released records', async () => {
    await assertListDenied(STAFF, 'disciplinaryActions', {
      filters: [eq('employeeUid', 'uid-subject'), eq('releasedToEmployee', true)],
    })
  })
})

describe('HR & General Admin: Calendar and Employee Communication', () => {
  const HR_ADMIN = user('hrGeneralAdmin', 'uid-hra', 'hrGeneralAdmin', 'human_resources', 'boh_nourish_group')
  // calendarService.subscribeToUpcomingEvents / subscribeToEventsInRange name no outlet or participant.
  const agenda = { orderBy: [['startAt', 'ASCENDING']] }

  test('ticking Calendar > Manage opens the whole calendar', async () => {
    await seed('roles/hrGeneralAdmin', { permissions: ['calendar.read', 'calendar.create', 'calendar.manage'] })
    await assertListAllowed(HR_ADMIN, 'calendarEvents', agenda)
    await assertListAllowed(HR, 'calendarEvents', agenda)
  })

  test('Read alone does not, because every role holds it', async () => {
    await seed('roles/hrGeneralAdmin', { permissions: ['calendar.read', 'calendar.create'] })
    await assertListDenied(HR_ADMIN, 'calendarEvents', agenda)
    await assertListDenied(STAFF, 'calendarEvents', agenda)
  })

  test('everyone else lists only events they are invited to or scheduled', async () => {
    const orderBy = [['startAt', 'ASCENDING']]
    for (const reader of [STAFF, KITCHEN_ULU]) {
      const uid = reader === STAFF ? 'uid-staff' : 'uid-kl-ulu'
      await assertListAllowed(reader, 'calendarEvents', { filters: [arrayContains('participants', uid)], orderBy })
      await assertListAllowed(reader, 'calendarEvents', { filters: [eq('createdBy', uid)], orderBy })
      await assertListDenied(reader, 'calendarEvents', { filters: [arrayContains('participants', 'uid-hr')], orderBy })
      await assertListDenied(reader, 'calendarEvents', agenda)
    }
  })

  test('an outlet leader cannot open an event at their outlet without an invitation', async () => {
    const event = { createdBy: 'uid-hr', outletId: 'nourish_uluwatu' }
    await seed('calendarEvents/not-invited', { ...event, participants: ['uid-hr'] })
    await seed('calendarEvents/invited', { ...event, participants: ['uid-kl-ulu'] })
    await assertDenied(KITCHEN_ULU, 'calendarEvents/not-invited')
    await assertListDenied(KITCHEN_ULU, 'calendarEvents', { filters: [eq('outletId', 'nourish_uluwatu')] })
    await assertAllowed(KITCHEN_ULU, 'calendarEvents/invited')
  })

  test('the communication register lists every department, like hrManager', async () => {
    await assertListAllowed(HR_ADMIN, 'disciplinaryActions', { orderBy: [['createdAt', 'DESCENDING']] })
  })
})

describe('meetingMinutes: participants, the scheduler and, once published, Super Admin', () => {
  const list = (uid, published = true) => ({
    filters: [arrayContains('readers', uid), ...(published ? [eq('minutesStatus', 'published')] : [])],
    orderBy: [['publishedAt', 'DESCENDING']],
  })

  before(async () => {
    const readers = ['uid-kl-ulu', 'uid-staff']
    await seed('meetingMinutes/published', { readers, minutesStatus: 'published' })
    await seed('meetingMinutes/draft', { readers, minutesStatus: 'draft' })
    await seed('roles/headChef', { permissions: ['calendar.read', 'calendar.writeMinutes'] })
    await seed('roles/staff', { permissions: ['calendar.read'] })
    await seed('tasks/from-meeting', { assignedTo: ['uid-kl-ulu'], assignedBy: 'uid-hr', referenceId: 'published', viewers: readers })
  })

  test('the meeting and Super Admin read published minutes; no other role opens them from outside', async () => {
    await assertAllowed(STAFF, 'meetingMinutes/published')
    await assertAllowed(SUPER, 'meetingMinutes/published')
    for (const outsider of [HR, GM, DIRECTOR, BAR_ULU]) await assertDenied(outsider, 'meetingMinutes/published')
  })

  test('a draft opens only for a writer in the meeting', async () => {
    await assertAllowed(KITCHEN_ULU, 'meetingMinutes/draft')
    await assertDenied(STAFF, 'meetingMinutes/draft')
    await assertDenied(GM, 'meetingMinutes/draft')
    await assertDenied(SUPER, 'meetingMinutes/draft')
  })

  test('the dashboard list must name the reader and ask for published ones', async () => {
    await assertListAllowed(STAFF, 'meetingMinutes', list('uid-staff'))
    await assertListDenied(STAFF, 'meetingMinutes', list('uid-staff', false))
    await assertListDenied(STAFF, 'meetingMinutes', list('uid-kl-ulu'))
    await assertListDenied(HR, 'meetingMinutes', { orderBy: [['publishedAt', 'DESCENDING']] })
  })

  test('the meeting follows its tasks, others do not', async () => {
    const tasks = (uid) => ({ filters: [eq('referenceId', 'published'), arrayContains('viewers', uid)] })
    await assertListAllowed(STAFF, 'tasks', tasks('uid-staff'))
    await assertListDenied(BAR_ULU, 'tasks', tasks('uid-staff'))
    // MinutesView from outside the meeting: Super Admin sends no viewers filter.
    await assertListAllowed(SUPER, 'tasks', { filters: [eq('referenceId', 'published')] })
    await assertDenied(BAR_ULU, 'tasks/from-meeting')
  })

  test('nobody writes them directly', async () => {
    assert.equal(await write(SUPER, 'meetingMinutes/published'), 403)
  })
})

describe('Super Admin opens every module page', () => {
  test('Team Chat lists every channel, and the unfiltered list stays closed to staff', async () => {
    await seed('chatChannels/other-outlet', { scopeType: 'outlet', outletId: 'nourish_ungasan', departmentId: null })
    await assertListAllowed(SUPER, 'chatChannels', {})
    await assertListDenied(STAFF, 'chatChannels', {})
  })

  test('Team Training lists any department', async () => {
    const query = { filters: [eq('departmentId', 'bar')] }
    await assertListAllowed(SUPER, 'trainingAssignments', query)
    await assertListDenied(KITCHEN_ULU, 'trainingAssignments', query)
  })
})

describe('list: equipment — the outlet filter has to be on the query', () => {
  test('Engineering and the executives list the whole register', async () => {
    await assertListAllowed(ENGINEERING, 'equipment', { orderBy: [['assetCode', 'ASCENDING']] })
    await assertListAllowed(GM, 'equipment', { orderBy: [['assetCode', 'ASCENDING']] })
  })

  test('a non-elevated caller sends where(outletId) and is allowed', async () => {
    // equipmentService.subscribeToRegister adds this constraint for anyone
    // outside EQUIPMENT_ALL_OUTLET_ROLES. It used to send orderBy('assetCode')
    // alone and filter outlet client-side, which rules refused in its entirety
    // — the register rendered permanently empty for every leader and staff
    // member (AC #12 unmet), and silently, because the call passed no onError.
    await assertListAllowed(KITCHEN_ULU, 'equipment', {
      filters: [eq('outletId', 'nourish_uluwatu')],
      orderBy: [['assetCode', 'ASCENDING']],
    })
    await assertListAllowed(STAFF, 'equipment', {
      filters: [eq('outletId', 'nourish_uluwatu')],
      orderBy: [['assetCode', 'ASCENDING']],
    })
  })

  test('...and is still denied without it, which is why the constraint is added', async () => {
    await assertListDenied(KITCHEN_ULU, 'equipment', { orderBy: [['assetCode', 'ASCENDING']] })
  })

  test('nor can they claim another outlet', async () => {
    await assertListDenied(KITCHEN_ULU, 'equipment', {
      filters: [eq('outletId', 'nourish_ungasan')],
      orderBy: [['assetCode', 'ASCENDING']],
    })
  })
})

describe('list: employees — department scoping has to be in the query', () => {
  test('HR lists every employee', async () => {
    await assertListAllowed(HR, 'employees', { orderBy: [['fullName', 'ASCENDING']] })
  })

  test('a department head must constrain departmentId and outletId', async () => {
    const own = [eq('departmentId', 'kitchen'), eq('outletId', 'nourish_uluwatu')]
    await assertListAllowed(KITCHEN_ULU, 'employees', { filters: own })
    // listActiveEmployeesInDepartment and the headcount tile
    await assertListAllowed(KITCHEN_ULU, 'employees', { filters: [eq('status', 'active'), ...own] })
    await assertListDenied(KITCHEN_ULU, 'employees', { filters: [eq('departmentId', 'kitchen')] })
    await assertListDenied(KITCHEN_UNG, 'employees', { filters: own })
    await assertListDenied(KITCHEN_ULU, 'employees', { orderBy: [['fullName', 'ASCENDING']] })
  })

  test('and cannot claim a department that is not theirs', async () => {
    await assertListDenied(KITCHEN_ULU, 'employees', {
      filters: [eq('departmentId', 'bar'), eq('outletId', 'nourish_uluwatu')],
    })
  })
})

describe('list: employees — the departments and outlets ticked on a role in Settings', () => {
  // employeeService.employeeScopeFilters: one department and one outlet per query.
  const at = (departmentId, outletId) => ({ filters: [eq('departmentId', departmentId), eq('outletId', outletId)] })
  const inDepartment = (departmentId) => ({ filters: [eq('departmentId', departmentId)] })
  const BOH = 'boh_nourish_group'
  const ULU = 'nourish_uluwatu'
  const CASHIER_SPV = user('cashierSupervisor', 'uid-cs', 'cashierSupervisor', 'cashier', ULU)
  const GROUP_BAR = user('groupBeverageManager', 'uid-gb', 'groupBeverageManager', 'bar', 'nourish_ungasan')

  test('ticked departments and outlets apply together, and nothing else opens', async () => {
    await seed('roles/finance', { permissions: ['employees.read'], employeeDepartments: ['kitchen'], employeeOutlets: [ULU] })
    for (const department of ['finance_accounting', 'kitchen']) {
      for (const outlet of [BOH, ULU]) await assertListAllowed(FINANCE, 'employees', at(department, outlet))
      await assertListDenied(FINANCE, 'employees', at(department, 'nourish_berawa'))
      await assertListDenied(FINANCE, 'employees', inDepartment(department))
    }
    await assertListDenied(FINANCE, 'employees', at('bar', ULU))
    await assertListDenied(FINANCE, 'employees', {})
    await assertAllowed(FINANCE, 'employees/emp-cook')
    await assertDenied(FINANCE, 'employees/emp-cook/compensation/current')
  })

  test("'all' opens every outlet, still only for the role's departments", async () => {
    await seed('roles/finance', { permissions: ['employees.read'], employeeOutlets: ['all'] })
    await assertListAllowed(FINANCE, 'employees', inDepartment('finance_accounting'))
    await assertListDenied(FINANCE, 'employees', inDepartment('kitchen'))
  })

  test('a role document from before the setting reads its own department and outlet only', async () => {
    await seed('roles/finance', { permissions: ['employees.read'] })
    await assertListAllowed(FINANCE, 'employees', at('finance_accounting', BOH))
    await assertListDenied(FINANCE, 'employees', at('finance_accounting', ULU))
    await assertListDenied(FINANCE, 'employees', at('kitchen', BOH))
  })

  test('the ticks need employees.read', async () => {
    await seed('roles/finance', { permissions: [], employeeDepartments: ['kitchen'], employeeOutlets: ['all'] })
    await assertListDenied(FINANCE, 'employees', at('kitchen', ULU))
    await assertListDenied(FINANCE, 'employees', at('finance_accounting', ULU))
  })

  test('employees.read opens the own department for a role outside the head list', async () => {
    await seed('roles/cashierSupervisor', { permissions: [] })
    await assertListDenied(CASHIER_SPV, 'employees', at('cashier', ULU))
    await seed('roles/cashierSupervisor', { permissions: ['employees.read'] })
    await assertListAllowed(CASHIER_SPV, 'employees', at('cashier', ULU))
    await assertListDenied(CASHIER_SPV, 'employees', at('kitchen', ULU))
  })

  test('a group head sees their department at every outlet', async () => {
    await assertListAllowed(GROUP_BAR, 'employees', inDepartment('bar'))
    await assertListDenied(GROUP_BAR, 'employees', inDepartment('kitchen'))
  })
})

describe('securityShiftReports: decided by the role document, not a role list', () => {
  // securityShiftReportService.subscribeToReports
  const query = { filters: [eq('isArchived', false)], orderBy: [['createdAt', 'DESCENDING']] }

  test('a role with securityShiftReports.read can open and list them, and so can superAdmin', async () => {
    for (const reader of [GUARD, SUPER]) {
      await assertAllowed(reader, 'securityShiftReports/r1')
      await assertListAllowed(reader, 'securityShiftReports', query)
    }
  })

  test('a role without it cannot, whatever its rank, nor can one with no role document', async () => {
    // HR is seeded with submit only; STAFF has no roles doc.
    for (const reader of [HR, STAFF]) {
      await assertDenied(reader, 'securityShiftReports/r1')
      await assertListDenied(reader, 'securityShiftReports', query)
    }
  })

  test('ticking and unticking the permission takes effect at once', async () => {
    await assertDenied(KITCHEN_ULU, 'securityShiftReports/r1')
    await seed('roles/headChef', { permissions: ['securityShiftReports.read'] })
    await assertAllowed(KITCHEN_ULU, 'securityShiftReports/r1')
    await seed('roles/headChef', { permissions: [] })
    await assertDenied(KITCHEN_ULU, 'securityShiftReports/r1')
  })
})

describe('vendorLoadings: shares the security shift report permission', () => {
  // vendorLoadingService.subscribeToVendorLoadings
  const query = { filters: [eq('isArchived', false)], orderBy: [['createdAt', 'DESCENDING']] }

  test('only securityShiftReports.read and superAdmin can open and list them', async () => {
    for (const reader of [GUARD, SUPER]) {
      await assertAllowed(reader, 'vendorLoadings/v1')
      await assertListAllowed(reader, 'vendorLoadings', query)
    }
    for (const reader of [HR, STAFF]) {
      await assertDenied(reader, 'vendorLoadings/v1')
      await assertListDenied(reader, 'vendorLoadings', query)
    }
  })
})

describe('list: own-record collections', () => {
  test('NotificationBell.tsx:16 — where(recipientUid,==,uid) + orderBy(createdAt)', async () => {
    await assertListAllowed(STAFF, 'notifications', {
      filters: [eq('recipientUid', 'uid-staff')],
      orderBy: [['createdAt', 'DESCENDING']],
    })
  })

  test('an unfiltered notification list is denied for everyone', async () => {
    await assertListDenied(STAFF, 'notifications', { orderBy: [['createdAt', 'DESCENDING']] })
    await assertListDenied(SUPER, 'notifications', { orderBy: [['createdAt', 'DESCENDING']] })
  })

  test('and nobody can list someone else’s', async () => {
    await assertListDenied(KITCHEN_ULU, 'notifications', { filters: [eq('recipientUid', 'uid-staff')] })
  })
})
