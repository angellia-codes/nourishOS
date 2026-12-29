import { useEffect, useMemo, useState } from 'react'
import { useLoadState } from '@/hooks'
import { EmptyState, LoadError, ReportTable, type ReportTableColumn, TableSkeleton } from '@/components/shared'
import { OUTLETS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import { formatCurrency } from '@/utils'
import * as employeeService from '@/features/hr/services/employeeService'
import * as recruitmentService from '@/features/recruitment/recruitmentService'
import * as payrollService from '@/features/hr/payroll/payrollService'
import * as revenueService from '@/features/hr/payroll/revenueService'
import { buildManningBudgetRows, buildSeasonalActualRows } from '../utils/manningBudget'
import type { Employee, Requisition, MonthlyRevenue } from '@/types'
import type { ManningCostSummaryRow } from '@/features/hr/payroll/payrollService'

/** Civil-date, local calendar. */
function todayIsoLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

interface SeasonalBudgetRow {
  outletId: string
  outletName: string
  departmentId: string
  departmentName: string
  budgetedOpenings: number
  filledCount: number
  gap: number
  activeHeadcount: number
  avgActiveLowSeason: number | null
  avgActiveHighSeason: number | null
}

const BUDGET_COLUMNS: ReportTableColumn<SeasonalBudgetRow>[] = [
  { get header() { return tx('Outlet') }, value: (r) => r.outletName },
  { get header() { return tx('Department') }, value: (r) => r.departmentName },
  { get header() { return tx('Budgeted') }, value: (r) => String(r.budgetedOpenings), align: 'right' },
  { get header() { return tx('Filled') }, value: (r) => String(r.filledCount), align: 'right' },
  { get header() { return tx('Gap') }, value: (r) => String(r.gap), align: 'right' },
  { get header() { return tx('Active Now') }, value: (r) => String(r.activeHeadcount), align: 'right' },
  { get header() { return tx('Avg Active (Low Season)') }, value: (r) => (r.avgActiveLowSeason?.toFixed(1) ?? '—'), align: 'right' },
  { get header() { return tx('Avg Active (High Season)') }, value: (r) => (r.avgActiveHighSeason?.toFixed(1) ?? '—'), align: 'right' },
]

interface CostVsRevenueRow {
  key: string
  outletId: string
  outletName: string
  periodMonth: string
  manningCost: number
  revenue: number | null
  costPercentOfRevenue: number | null
}

const OUTLET_NAMES: Record<string, string> = Object.fromEntries(OUTLETS.map((o) => [o.id, o.name]))

const COST_COLUMNS: ReportTableColumn<CostVsRevenueRow>[] = [
  { get header() { return tx('Outlet') }, value: (r) => r.outletName },
  { get header() { return tx('Month') }, value: (r) => r.periodMonth },
  { get header() { return tx('Manning Cost (Net)') }, value: (r) => formatCurrency(r.manningCost), align: 'right' },
  { get header() { return tx('Revenue') }, value: (r) => (r.revenue === null ? '—' : formatCurrency(r.revenue)), align: 'right' },
  {
    get header() { return tx('Cost as % of Revenue') },
    value: (r) => (r.costPercentOfRevenue === null ? '—' : `${r.costPercentOfRevenue.toFixed(1)}%`),
    align: 'right',
  },
]

/**
 * hr.md §16 — budgeted vs actual headcount by season, plus manning cost
 * (payroll-sourced) vs monthly revenue. Manning Cost here is deliberately
 * payroll-sourced, reversing the prior "no compensation data" scope
 * boundary — see src/features/hr/CLAUDE.md. The uniform/asset procurement
 * spend this report used to show moved to the Inventory Cost report.
 */
export function ManningBudgetReportPage() {
  const lang = useLang()
  const [requisitions, setRequisitions] = useState<Requisition[] | null>(null)
  const [employees, setEmployees] = useState<Employee[] | null>(null)
  const [costSummary, setCostSummary] = useState<ManningCostSummaryRow[] | null>(null)
  const [revenue, setRevenue] = useState<MonthlyRevenue[]>([])
  const { failure, attempt, fail, retry } = useLoadState()
  // Cost is gated more narrowly than the rest of the report, so it fails on its own.
  const { failure: costFailure, attempt: costAttempt, fail: costFail, retry: retryCost } = useLoadState()

  useEffect(() => {
    return recruitmentService.subscribeToRequisitions(setRequisitions, fail)
  }, [attempt, fail])

  useEffect(() => {
    return employeeService.subscribeToEmployees(setEmployees, fail)
  }, [attempt, fail])

  useEffect(() => {
    payrollService
      .getManningCostSummary()
      .then(setCostSummary)
      .catch(costFail)
  }, [costAttempt, costFail])

  useEffect(() => {
    return revenueService.subscribeToMonthlyRevenue(setRevenue, () => setRevenue([]))
  }, [])

  const asOfIso = useMemo(() => todayIsoLocal(), [])

  const budgetRows: SeasonalBudgetRow[] = useMemo(() => {
    if (!requisitions || !employees) return []
    const budget = buildManningBudgetRows(requisitions, employees)
    const seasonal = buildSeasonalActualRows(employees, asOfIso)

    return budget.map((row) => {
      const key = `${row.outletId}::${row.departmentId}`
      const low = seasonal.find((s) => `${s.outletId}::${s.departmentId}` === key && s.season === 'low')
      const high = seasonal.find((s) => `${s.outletId}::${s.departmentId}` === key && s.season === 'high')
      return {
        ...row,
        avgActiveLowSeason: low?.avgActiveHeadcount ?? null,
        avgActiveHighSeason: high?.avgActiveHeadcount ?? null,
      }
    })
  }, [requisitions, employees, asOfIso, lang])

  const costRows: CostVsRevenueRow[] = useMemo(() => {
    const revenueByKey = new Map(revenue.map((r) => [`${r.outletId}::${r.periodMonth}`, r.amount]))
    return (costSummary ?? []).map((cost) => {
      const key = `${cost.outletId}::${cost.periodMonth}`
      const revenueAmount = revenueByKey.get(key) ?? null
      return {
        key,
        outletId: cost.outletId,
        outletName: OUTLET_NAMES[cost.outletId] ?? cost.outletId,
        periodMonth: cost.periodMonth,
        manningCost: cost.totalNet,
        revenue: revenueAmount,
        costPercentOfRevenue: revenueAmount && revenueAmount > 0 ? (cost.totalNet / revenueAmount) * 100 : null,
      }
    })
  }, [costSummary, revenue, lang])

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('Manning Budget & Cost Report')}</h1>
        <p className="text-sm text-muted-foreground">
          {tx('Budgeted vs actual headcount by season, and manning cost vs monthly revenue.')}
        </p>
      </div>

      {failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText={tx("Your role can't view manpower requests, which this report is built from.")}
        />
      ) : requisitions === null || employees === null ? (
        <TableSkeleton columns={4} />
      ) : (
        <>
          <div>
            <h2 className="mb-2 text-base font-medium text-foreground">{tx('Budget vs Actual, by Season')}</h2>
            {budgetRows.length === 0 ? (
              <EmptyState title={tx('No budgeted requisitions')} description={tx('No approved, budgeted manpower requests yet.')} />
            ) : (
              <ReportTable columns={BUDGET_COLUMNS} rows={budgetRows} rowKey={(r) => `${r.outletId}::${r.departmentId}`} />
            )}
          </div>

          <div>
            <h2 className="mb-2 text-base font-medium text-foreground">{tx('Manning Cost vs Revenue')}</h2>
            {costFailure ? (
              <LoadError
                failure={costFailure}
                onRetry={retryCost}
                deniedText={tx('Manning cost is limited to HR Manager, General Manager, Director and Super Admin.')}
              />
            ) : costSummary === null ? (
              <TableSkeleton rows={3} columns={4} />
            ) : costRows.length === 0 ? (
              <EmptyState title={tx('No payroll or revenue data yet')} description={tx('Import payroll and record monthly revenue to populate this table.')} />
            ) : (
              <ReportTable columns={COST_COLUMNS} rows={costRows} rowKey={(r) => r.key} />
            )}
          </div>
        </>
      )}
    </div>
  )
}
