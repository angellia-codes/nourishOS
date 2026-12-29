import { useEffect, useMemo, useState } from 'react'
import { useLoadState } from '@/hooks'
import { Download, GraduationCap, ScrollText, UserCheck, Users } from 'lucide-react'
import { Button, Select } from '@/components/ui'
import {
  EmptyState,
  LoadedCount,
  LoadError,
  MetricTile,
  ReportTable,
  type ReportTableColumn,
  TableSkeleton,
} from '@/components/shared'
import { DEPARTMENTS, OUTLETS } from '@/constants'
import { EMPLOYMENT_STATUS_LABELS } from '@/constants/hr'
import { POSITION_LABELS } from '@/constants/positions'
import * as employeeService from '@/features/hr/services/employeeService'
import { exportEmployeesToCsv } from '@/features/hr/utils/employeeExport'
import { formatTenure } from '@/features/hr/utils/employeeIndicators'
import { buildEmploymentStatusBreakdown } from '@/features/hr/reports/utils/employmentStatusBreakdown'
import { tx, useLang } from '@/lib/i18n'
import type { Employee } from '@/types'

const OUTLET_NAMES: Record<string, string> = Object.fromEntries(OUTLETS.map((o) => [o.id, o.name]))
const DEPARTMENT_NAMES: Record<string, string> = Object.fromEntries(DEPARTMENTS.map((d) => [d.id, d.name]))

const COLUMNS: ReportTableColumn<Employee>[] = [
  { get header() { return tx('Employee Number') }, value: (e) => e.employeeNumber },
  { get header() { return tx('Name') }, value: (e) => e.fullName },
  { get header() { return tx('Position') }, value: (e) => POSITION_LABELS[e.position as keyof typeof POSITION_LABELS] ?? e.position },
  { get header() { return tx('Department') }, value: (e) => DEPARTMENT_NAMES[e.departmentId] ?? e.departmentId },
  { get header() { return tx('Outlet') }, value: (e) => OUTLET_NAMES[e.outletId] ?? e.outletId },
  { get header() { return tx('Employment Status') }, value: (e) => EMPLOYMENT_STATUS_LABELS[e.employmentStatus] },
  { get header() { return tx('Join Date') }, value: (e) => e.joinDate },
  { get header() { return tx('Tenure') }, value: (e) => formatTenure(e.joinDate) },
]

/** hr.md §16 "Employee List" / "Headcount" — the current active roster. */
export function ActiveEmployeeReportPage() {
  useLang()
  const [employees, setEmployees] = useState<Employee[] | null>(null)
  const [outletFilter, setOutletFilter] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    return employeeService.subscribeToEmployees(setEmployees, fail)
  }, [attempt, fail])

  const active = useMemo(() => (employees ?? []).filter((e) => e.status === 'active'), [employees])

  const filtered = useMemo(
    () =>
      active.filter((e) => {
        if (outletFilter && e.outletId !== outletFilter) return false
        if (departmentFilter && e.departmentId !== departmentFilter) return false
        return true
      }),
    [active, outletFilter, departmentFilter],
  )

  const outletIds = useMemo(() => Array.from(new Set(active.map((e) => e.outletId))).sort(), [active])
  const departmentIds = useMemo(() => Array.from(new Set(active.map((e) => e.departmentId))).sort(), [active])

  const breakdown = useMemo(() => buildEmploymentStatusBreakdown(filtered), [filtered])

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Active Employee Report')}</h1>
          <p className="text-sm text-muted-foreground">
            <LoadedCount ready={employees !== null} failure={failure}>
              {tx('{filteredCount} of {activeCount} active employees', { filteredCount: filtered.length, activeCount: active.length })}
            </LoadedCount>
          </p>
        </div>
        <Button variant="secondary" disabled={filtered.length === 0} onClick={() => exportEmployeesToCsv(filtered, 'active-employees.csv')}>
          <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {tx('Export')}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Select value={outletFilter} onChange={(e) => setOutletFilter(e.target.value)} aria-label={tx('Filter by outlet')}>
          <option value="">{tx('All outlets')}</option>
          {outletIds.map((id) => (
            <option key={id} value={id}>
              {OUTLET_NAMES[id] ?? id}
            </option>
          ))}
        </Select>
        <Select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          aria-label={tx('Filter by department')}
        >
          <option value="">{tx('All departments')}</option>
          {departmentIds.map((id) => (
            <option key={id} value={id}>
              {DEPARTMENT_NAMES[id] ?? id}
            </option>
          ))}
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricTile label="PKWT + PKWTT" value={failure ? '—' : employees && breakdown.pkwtCombined} icon={Users} />
        <MetricTile label={tx('Daily Worker')} value={failure ? '—' : employees && breakdown.dailyWorker} icon={UserCheck} />
        {breakdown.ojt > 0 && <MetricTile label={tx('On-the-Job Training')} value={breakdown.ojt} icon={GraduationCap} />}
        {breakdown.other > 0 && <MetricTile label={tx('Other')} value={breakdown.other} icon={ScrollText} />}
      </div>

      {failure ? (
        <LoadError failure={failure} onRetry={retry} />
      ) : employees === null ? (
        <TableSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={tx('No active employees')}
          description={active.length > 0 ? tx('No records match these filters.') : tx('Add employees to the database to see them here.')}
          action={
            active.length > 0 ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setOutletFilter('')
                  setDepartmentFilter('')
                }}
              >
                {tx('Clear filters')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ReportTable columns={COLUMNS} rows={filtered} rowKey={(e) => e.id} />
      )}
    </div>
  )
}
