import { useEffect, useState } from 'react'
import { collection, query, where, getCountFromServer } from 'firebase/firestore'
import { Users, Stamp, ListChecks, Megaphone } from 'lucide-react'
import { db } from '@/services/firebase'
import { MetricTile } from '@/components/shared'
import { useAuth, useEmployeeScope, usePermissions } from '@/hooks'
import { t, useLang } from '@/lib/i18n'
import { COLLECTIONS, HR_REPORT_ROLES, PERMISSIONS, ROUTES } from '@/constants'
import { employeeScopeFilters } from '@/features/hr/services/employeeService'
import { approvalService, taskService } from '@/services/shared'
import * as announcementService from '@/features/communications/announcements/announcementService'
import { isTerminal } from '@/features/communications/tasks/taskFormat'

/** Shown for a figure that could not be read: a zero would be a claim, and null means still loading. */
const UNREAD = '—'

/**
 * dashboard.md §7 — FEATURE_SPECIFICATIONS.md Module 2 KPI Cards. Three of
 * four tiles reuse the same subscriptions the widgets below already hold
 * (zero new Firestore reads); Active Employees is the one new read, a single
 * count aggregation query (no documents fetched, no listener — headcount
 * doesn't need to be live-second-accurate on a dashboard). Below HR it covers
 * the departments and outlets the user may see (useEmployeeScope), as one count
 * per pair because the rules deny a broader query, and opens My Team.
 */
export function KpiCardsRow() {
  const lang = useLang()
  const { user, profile } = useAuth()
  const uid = user?.uid ?? null
  const roleId = profile?.roleId ?? null
  const { can } = usePermissions()
  const scope = useEmployeeScope()
  const canViewHrReports = roleId ? (HR_REPORT_ROLES as readonly string[]).includes(roleId) : false

  const [activeEmployees, setActiveEmployees] = useState<number | typeof UNREAD | null>(null)
  const [pendingApprovals, setPendingApprovals] = useState<number | typeof UNREAD | null>(null)
  const [openTasks, setOpenTasks] = useState<number | typeof UNREAD | null>(null)
  const [announcementCount, setAnnouncementCount] = useState<number | typeof UNREAD | null>(null)

  useEffect(() => {
    let cancelled = false
    const active = query(collection(db, COLLECTIONS.EMPLOYEES), where('status', '==', 'active'))
    const counts = scope ? employeeScopeFilters(scope).map((filters) => query(active, ...filters)) : [active]
    Promise.all(counts.map((source) => getCountFromServer(source)))
      .then((snaps) => {
        if (!cancelled) setActiveEmployees(snaps.reduce((total, snap) => total + snap.data().count, 0))
      })
      .catch(() => {
        if (!cancelled) setActiveEmployees(UNREAD)
      })
    return () => {
      cancelled = true
    }
  }, [scope])

  useEffect(() => {
    if (!roleId) return
    return approvalService.subscribeToApprovalQueue(
      roleId,
      (rows) => setPendingApprovals(rows.length),
      () => setPendingApprovals(UNREAD),
    )
  }, [roleId])

  useEffect(() => {
    if (!uid) return
    return taskService.subscribeToMyTasks(
      uid,
      (tasks) => setOpenTasks(tasks.filter((task) => !isTerminal(task.taskStatus)).length),
      () => setOpenTasks(UNREAD),
    )
  }, [uid])

  useEffect(() => {
    if (!uid) return
    return announcementService.subscribeToMyFeed(
      uid,
      (rows) => setAnnouncementCount(rows.length),
      () => setAnnouncementCount(UNREAD),
    )
  }, [uid])

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <MetricTile
        label={t(scope ? { en: 'Active Employees (Dept)', id: 'Karyawan Aktif (Dept)' } : { en: 'Active Employees', id: 'Karyawan Aktif' }, lang)}
        value={activeEmployees}
        icon={Users}
        to={canViewHrReports ? '/hr/reports/active-employees' : can(PERMISSIONS.EMPLOYEES_READ) ? ROUTES.TEAM : undefined}
      />
      <MetricTile label={t({ en: 'Pending Approvals', id: 'Menunggu Persetujuan' }, lang)} value={pendingApprovals} icon={Stamp} />
      <MetricTile label={t({ en: 'Open Tasks', id: 'Tugas Terbuka' }, lang)} value={openTasks} icon={ListChecks} />
      <MetricTile label={t({ en: 'Announcements', id: 'Pengumuman' }, lang)} value={announcementCount} icon={Megaphone} />
    </div>
  )
}
