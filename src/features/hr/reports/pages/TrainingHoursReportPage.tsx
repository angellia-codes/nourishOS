import { useEffect, useMemo, useState } from 'react'
import { useLoadState } from '@/hooks'
import { Select } from '@/components/ui'
import { EmptyState, LoadError, ReportTable, type ReportTableColumn, TableSkeleton } from '@/components/shared'
import { OUTLETS } from '@/constants'
import * as employeeService from '@/features/hr/services/employeeService'
import * as trainingService from '@/features/hr/training/trainingService'
import { tx, useLang } from '@/lib/i18n'
import { buildTrainingHoursRows, type TrainingHoursRow } from '../utils/trainingHours'
import type { Employee, Training, TrainingAssignment, TrainingTopic } from '@/types'

const OUTLET_NAMES: Record<string, string> = Object.fromEntries(OUTLETS.map((o) => [o.id, o.name]))

const COLUMNS: ReportTableColumn<TrainingHoursRow>[] = [
  { get header() { return tx('Employee') }, value: (r) => r.employeeName },
  { get header() { return tx('Outlet') }, value: (r) => r.outletName },
  { get header() { return tx('Department') }, value: (r) => r.departmentName },
  { get header() { return tx('Trainings Completed') }, value: (r) => String(r.completedCount), align: 'right' },
  { get header() { return tx('Total Hours') }, value: (r) => r.totalHours.toFixed(1), align: 'right' },
]

/** Per-employee rollup of completed-training hours, from Training.durationHours. */
export function TrainingHoursReportPage() {
  useLang()
  const [employees, setEmployees] = useState<Employee[] | null>(null)
  const [trainings, setTrainings] = useState<Training[] | null>(null)
  const [assignments, setAssignments] = useState<TrainingAssignment[] | null>(null)
  const [topics, setTopics] = useState<TrainingTopic[]>([])
  const [outletFilter, setOutletFilter] = useState('')
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => employeeService.subscribeToEmployees(setEmployees, fail), [attempt, fail])
  useEffect(() => trainingService.subscribeToLegacyTrainings(setTrainings, fail), [attempt, fail])
  useEffect(() => trainingService.subscribeToTrainingTopics(setTopics), [])
  useEffect(() => trainingService.subscribeToAllTrainingAssignments(setAssignments, fail), [attempt, fail])

  const rows = useMemo(() => {
    if (!employees || !trainings || !assignments) return []
    const all = buildTrainingHoursRows(employees, trainings, assignments, topics)
    return outletFilter ? all.filter((r) => r.outletId === outletFilter) : all
  }, [employees, trainings, assignments, topics, outletFilter])

  const outletIds = useMemo(() => Array.from(new Set((employees ?? []).map((e) => e.outletId))).sort(), [employees])

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('Training Hours Report')}</h1>
        <p className="text-sm text-muted-foreground">{tx('Completed training hours, per employee.')}</p>
      </div>

      <Select value={outletFilter} onChange={(e) => setOutletFilter(e.target.value)} aria-label={tx('Filter by outlet')}>
        <option value="">{tx('All outlets')}</option>
        {outletIds.map((id) => (
          <option key={id} value={id}>
            {OUTLET_NAMES[id] ?? id}
          </option>
        ))}
      </Select>

      {failure ? (
        <LoadError failure={failure} onRetry={retry} />
      ) : employees === null || trainings === null || assignments === null ? (
        <TableSkeleton columns={4} />
      ) : rows.length === 0 ? (
        <EmptyState title={tx('No completed training yet')} description={tx('Hours count once a trainer signs a topic off.')} />
      ) : (
        <ReportTable columns={COLUMNS} rows={rows} rowKey={(r) => r.employeeId} />
      )}
    </div>
  )
}
