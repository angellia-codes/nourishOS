/**
 * clear-payroll-attendance — remove one month of payroll and attendance, after
 * saving a backup that this same script can put back.
 *
 * No callable deletes a payroll batch or an attendance period, by design:
 * corrections supersede. This is for the other case, a month that was imported
 * while setting the system up and should not be there at all. Leaving it would
 * put it in Manning Cost and the People Report, and would block a re-import of
 * the same file or the same employees for that month.
 *
 * Deleted, for the --period given:
 *   payslips/{id}             by batchId, superseded ones included
 *   payrollBatches/{id}       by period
 *   attendanceRecords/{id}    by periodId (they carry no month of their own)
 *   attendancePeriods/{id}    by period, corrected (closed) versions included
 *   notifications/{id}        by referenceId, they would link to missing pages
 *   approvalRequests/Steps    ONLY while still pending, or they would sit in
 *                             Pending Approvals for a record that is gone
 *
 * With --revenue, also:
 *   monthlyRevenue/{id}       by periodMonth, every outlet's figure for the month
 *
 * Marked deleted, not erased (deleteFile's soft-delete convention):
 *   files/{id}                the attendance CSV archived at import
 *
 * Left alone:
 *   - auditLogs (append-only, AUDIT_LOG.md §8). One entry is added per deleted
 *     batch and period, and per one restored.
 *   - finished approvals and approvalHistory: who approved what, and when.
 *   - employees, compensation, payrollComponents, and monthlyRevenue without
 *     --revenue.
 *   - payrollRecords (the retired flat model) and every other month. Both are
 *     counted in the output so nothing is left behind unnoticed.
 *
 * Dry run by default. The backup is written and read back before the first
 * delete, and a document changed since it was read stops the run. Parents go
 * last, so an interrupted run can be repeated.
 *
 * THE BACKUP HOLDS SALARIES IN PLAIN TEXT. It is written outside the repo, to
 * <home>/NourishOS-backups unless --backup-dir says otherwise.
 *
 * Usage (from the repo root, PowerShell):
 *   node functions/tools/clear-payroll-attendance.mjs --key C:\path\to\sa.json --period 2026-08
 *   node functions/tools/clear-payroll-attendance.mjs --key C:\path\to\sa.json --period 2026-08 --apply
 *   node functions/tools/clear-payroll-attendance.mjs --key C:\path\to\sa.json --restore C:\path\to\backup.json --apply
 *
 * Add --revenue to either of the first two to include recorded monthly revenue.
 *
 * Against the emulator (no credentials needed):
 *   $env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080"
 *   node functions/tools/clear-payroll-attendance.mjs --project demo-nourishos --period 2026-08
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app'
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore'

const ACTOR = 'system:clear-payroll-attendance'
/** Firestore caps a batch at 500 writes. */
const CHUNK = 400

function parseArgs(argv) {
  const flags = { '--key': 'key', '--project': 'project', '--period': 'period', '--backup-dir': 'backupDir', '--restore': 'restore' }
  const args = { apply: false, revenue: false }
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--apply') args.apply = true
    else if (argv[i] === '--revenue') args.revenue = true
    else if (flags[argv[i]] && argv[i + 1] && !argv[i + 1].startsWith('--')) args[flags[argv[i]]] = argv[++i]
    else {
      console.error(`Unknown argument, or one missing its value: ${argv[i]}`)
      process.exit(2)
    }
  }
  if (!args.restore && !/^\d{4}-(0[1-9]|1[0-2])$/.test(args.period ?? '')) {
    console.error('--period YYYY-MM is required, for example --period 2026-08')
    process.exit(2)
  }
  return args
}

const args = parseArgs(process.argv.slice(2))
const emulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST)
const keyPath = args.key ?? process.env.GOOGLE_APPLICATION_CREDENTIALS
let projectId = args.project

try {
  if (keyPath) {
    const serviceAccount = JSON.parse(readFileSync(keyPath, 'utf8'))
    projectId = projectId ?? serviceAccount.project_id
    initializeApp({ credential: cert(serviceAccount), projectId })
  } else if (emulator) {
    projectId = projectId ?? 'demo-nourishos'
    initializeApp({ projectId })
  } else {
    initializeApp({ credential: applicationDefault(), projectId })
  }
} catch (error) {
  console.error(`Could not initialise the Admin SDK: ${error.message}`)
  console.error('Pass --key <path-to-service-account.json> (Console > Project settings > Service accounts).')
  process.exit(1)
}

const db = getFirestore()

// ---- Backup encoding: JSON has no Timestamp, so those are tagged. ----

function encode(value, where) {
  if (value instanceof Timestamp) return { __timestamp: [value.seconds, value.nanoseconds] }
  if (Array.isArray(value)) return value.map((item) => encode(item, where))
  if (value !== null && typeof value === 'object') {
    // A type this cannot write back must stop the run, not be saved wrongly.
    if (Object.getPrototypeOf(value) !== Object.prototype) {
      throw new Error(`Cannot back up a ${value.constructor?.name} in ${where}`)
    }
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encode(item, where)]))
  }
  if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`Cannot back up ${value} in ${where}`)
  return value
}

function decode(value) {
  if (Array.isArray(value)) return value.map(decode)
  if (value !== null && typeof value === 'object') {
    if (value.__timestamp) return new Timestamp(...value.__timestamp)
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decode(item)]))
  }
  return value
}

// ---- Shared helpers ----

async function where(collection, field, value) {
  return (await db.collection(collection).where(field, '==', value).get()).docs
}

async function whereEach(collection, field, ids) {
  return (await Promise.all(ids.map((id) => where(collection, field, id)))).flat()
}

async function inChunks(items, write) {
  for (let i = 0; i < items.length; i += CHUNK) {
    const batch = db.batch()
    for (const item of items.slice(i, i + CHUNK)) write(batch, item)
    await batch.commit()
  }
}

/** Same document shape as functions/src/lib/audit.ts. */
function auditEntry(resourceType, resourceId, action, values) {
  return {
    timestamp: FieldValue.serverTimestamp(),
    eventType: `${resourceType[0].toUpperCase()}${resourceType.slice(1)}${action === 'delete' ? 'Deleted' : 'Restored'}`,
    category: 'HR',
    module: 'hr',
    resourceType,
    resourceId,
    action,
    userId: ACTOR,
    userName: ACTOR,
    userRole: 'system',
    departmentId: null,
    outletId: null,
    severity: 'high',
    previousValues: action === 'delete' ? values : null,
    newValues: action === 'delete' ? null : values,
    metadata: { tool: 'functions/tools/clear-payroll-attendance.mjs' },
  }
}

const IMPORTS = { payrollBatches: 'payrollBatch', attendancePeriods: 'attendancePeriod' }
const AUDITED = { ...IMPORTS, monthlyRevenue: 'monthlyRevenue' }

async function audit(parents, action) {
  await inChunks(parents, (batch, { collection, id, data }) => {
    const values =
      collection === 'monthlyRevenue'
        ? { outletId: data.outletId, periodMonth: data.periodMonth, amount: data.amount }
        : { period: data.period, status: data.status, count: data.rowCount ?? data.recordCount ?? null }
    batch.set(db.collection('auditLogs').doc(), auditEntry(AUDITED[collection], id, action, values))
  })
}

// ---- Clear ----

async function clear() {
  const [batches, periods, revenue] = await Promise.all([
    where('payrollBatches', 'period', args.period),
    where('attendancePeriods', 'period', args.period),
    args.revenue ? where('monthlyRevenue', 'periodMonth', args.period) : [],
  ])
  const batchIds = batches.map((doc) => doc.id)
  const periodIds = periods.map((doc) => doc.id)

  const [payslips, records, notifications, batchApprovals, periodApprovals, importFiles] = await Promise.all([
    whereEach('payslips', 'batchId', batchIds),
    whereEach('attendanceRecords', 'periodId', periodIds),
    whereEach('notifications', 'referenceId', [...batchIds, ...periodIds]),
    whereEach('approvalRequests', 'resourceId', batchIds),
    whereEach('approvalRequests', 'resourceId', periodIds),
    whereEach('files', 'resourceId', periodIds),
  ])
  const approvals = [
    ...batchApprovals.filter((doc) => doc.get('resourceType') === 'payrollBatch'),
    ...periodApprovals.filter((doc) => doc.get('resourceType') === 'attendancePeriod'),
  ]
  const pending = approvals.filter((doc) => doc.get('approvalStatus') === 'pending')
  const steps = await whereEach('approvalSteps', 'approvalRequestId', pending.map((doc) => doc.id))
  const files = importFiles.filter(
    (doc) => doc.get('resourceType') === 'attendanceImport' && doc.get('fileStatus') !== 'deleted',
  )

  // Children first, parents last: a re-run finds children through parents.
  const toDelete = [...notifications, ...steps, ...pending, ...payslips, ...records, ...revenue, ...batches, ...periods]

  console.log(`Payroll batches for ${args.period}: ${batches.length}`)
  for (const doc of batches) {
    console.log(`   ${doc.id}  ${doc.get('outletId') ?? 'all outlets'}  ${doc.get('rowCount')} employees  [${doc.get('status')}]`)
  }
  console.log(`   payslips: ${payslips.length}`)
  console.log(`Attendance periods for ${args.period}: ${periods.length}`)
  for (const doc of periods) console.log(`   ${doc.id}  ${doc.get('recordCount')} employees  [${doc.get('status')}]`)
  console.log(`   attendance records: ${records.length}`)
  if (args.revenue) {
    console.log(`Monthly revenue for ${args.period}: ${revenue.length}`)
    for (const doc of revenue) console.log(`   ${doc.get('outletId')}  Rp ${doc.get('amount')}`)
  }
  console.log(`Notifications about them: ${notifications.length}`)
  console.log(`Unfinished approvals: ${pending.length} (${steps.length} step(s)). Finished approvals kept: ${approvals.length - pending.length}`)
  console.log(`Archived attendance CSVs to mark deleted: ${files.length}`)

  console.log('\nNot touched:')
  const chosen = { payrollBatches: batches, payslips, attendancePeriods: periods, attendanceRecords: records, monthlyRevenue: revenue, payrollRecords: [] }
  for (const [collection, docs] of Object.entries(chosen)) {
    const total = (await db.collection(collection).count().get()).data().count
    console.log(`   ${collection}: ${total - docs.length} other document(s)`)
  }

  if (toDelete.length + files.length === 0) {
    console.log('\nNothing to remove.')
    return
  }
  console.log(`\nTotal to delete: ${toDelete.length} document(s)`)

  const backup = {
    projectId,
    period: args.period,
    createdAt: new Date().toISOString(),
    documents: [...toDelete, ...files].map((doc) => ({
      collection: doc.ref.parent.id,
      id: doc.id,
      data: encode(doc.data(), doc.ref.path),
    })),
  }

  if (!args.apply) {
    console.log('\nDry run: nothing was deleted and no backup was written. Re-run with --apply.')
    return
  }

  const dir = args.backupDir ?? path.join(homedir(), 'NourishOS-backups')
  mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `payroll-attendance-${args.period}-${backup.createdAt.replace(/[:.]/g, '-')}.json`)
  const json = JSON.stringify(backup)
  writeFileSync(file, json, { flag: 'wx', mode: 0o600 })
  if (readFileSync(file, 'utf8') !== json) throw new Error(`The backup at ${file} did not read back correctly. Nothing was deleted.`)
  console.log(`\nBackup saved: ${file}\nIt can hold salaries in plain text. Keep it private.`)

  // The precondition refuses a document edited after it was backed up.
  await inChunks(files, (batch, doc) =>
    batch.update(
      doc.ref,
      { fileStatus: 'deleted', updatedAt: FieldValue.serverTimestamp(), updatedBy: ACTOR },
      { lastUpdateTime: doc.updateTime },
    ),
  )
  await inChunks(toDelete, (batch, doc) => batch.delete(doc.ref, { lastUpdateTime: doc.updateTime }))
  await audit([...revenue, ...batches, ...periods].map((doc) => ({ collection: doc.ref.parent.id, id: doc.id, data: doc.data() })), 'delete')

  const left = (await Promise.all([
    where('payrollBatches', 'period', args.period),
    where('payslips', 'period', args.period),
    where('attendancePeriods', 'period', args.period),
    whereEach('attendanceRecords', 'periodId', periodIds),
    args.revenue ? where('monthlyRevenue', 'periodMonth', args.period) : [],
  ])).flat()
  if (left.length > 0) {
    console.error(`\n${left.length} document(s) for ${args.period} are still there: ${left.slice(0, 5).map((doc) => doc.ref.path).join(', ')}`)
    process.exitCode = 1
    return
  }
  console.log(`\nDeleted ${toDelete.length} document(s). Checked: no payroll${args.revenue ? ', attendance or revenue' : ' or attendance'} is left for ${args.period}.`)
}

// ---- Restore ----

async function restore() {
  const backup = JSON.parse(readFileSync(args.restore, 'utf8'))
  if (backup.projectId !== projectId) {
    throw new Error(`This backup is from ${backup.projectId}, but you are connected to ${projectId}.`)
  }
  const documents = backup.documents.map((doc) => ({ ...doc, data: decode(doc.data) }))
  const refs = documents.map((doc) => db.collection(doc.collection).doc(doc.id))
  const existing = await db.getAll(...refs)
  // A files document was only marked deleted, so it is expected to be there.
  const missing = documents.filter((doc, i) => doc.collection === 'files' || !existing[i].exists)
  // The month may have been imported again since; two sets would double-count it.
  const restoring = new Set(documents.map((doc) => `${doc.collection}/${doc.id}`))
  for (const collection of Object.keys(IMPORTS)) {
    const clash = (await where(collection, 'period', backup.period)).filter((doc) => !restoring.has(doc.ref.path))
    if (clash.length > 0) throw new Error(`${clash[0].ref.path} is a newer import for ${backup.period}. Nothing was restored.`)
  }

  console.log(`Backup of ${backup.period} from ${backup.createdAt}: ${documents.length} document(s), ${missing.length} to put back.`)
  if (!args.apply) {
    console.log('Dry run: nothing was restored. Re-run with --apply.')
    return
  }
  await inChunks(missing, (batch, doc) => batch.set(db.collection(doc.collection).doc(doc.id), doc.data))
  await audit(missing.filter((doc) => AUDITED[doc.collection]), 'restore')
  console.log(`Restored ${missing.length} document(s).`)
}

console.log(`Project: ${projectId ?? '(from credentials)'}${emulator ? ' (emulator)' : ''}`)
console.log(`Mode:    ${args.restore ? 'restore' : 'clear'}, ${args.apply ? 'APPLY' : 'dry run'}\n`)

try {
  await (args.restore ? restore() : clear())
} catch (error) {
  console.error(`\nStopped: ${error.message}`)
  process.exitCode = 1
}
