import { useEffect, useMemo, useState } from 'react'
import { useLoadState } from '@/hooks'
import { EmptyState, LoadError, ReportTable, type ReportTableColumn, TableSkeleton } from '@/components/shared'
import { DEPARTMENTS, OUTLETS } from '@/constants'
import * as recruitmentService from '@/features/recruitment/recruitmentService'
import { timeToFillDays, timeToHireDays } from '@/features/recruitment/recruitmentFormat'
import { tx, useLang } from '@/lib/i18n'
import type { Candidate, CandidateStage, Requisition } from '@/types'
import { CANDIDATE_STAGE_LABELS, CANDIDATE_STAGES } from '@/types'

const DEPARTMENT_NAMES: Record<string, string> = Object.fromEntries(DEPARTMENTS.map((d) => [d.id, d.name]))
const OUTLET_NAMES: Record<string, string> = Object.fromEntries(OUTLETS.map((o) => [o.id, o.name]))

interface FunnelRow {
  stage: CandidateStage
  label: string
  count: number
}

function buildFunnelRows(candidates: Candidate[]): FunnelRow[] {
  return CANDIDATE_STAGES.map((stage) => ({
    stage,
    label: CANDIDATE_STAGE_LABELS[stage],
    count: candidates.filter((c) => c.currentStage === stage || c.stageHistory.some((h) => h.to === stage)).length,
  }))
}

interface TimeToHireRow {
  key: string
  label: string
  hiredCount: number
  averageDays: number
}

function buildTimeToHireRows(
  candidates: Candidate[],
  requisitionsById: Map<string, Requisition>,
  groupBy: (candidate: Candidate, requisition: Requisition | undefined) => string,
): TimeToHireRow[] {
  const groups = new Map<string, number[]>()
  for (const candidate of candidates) {
    if (candidate.currentStage !== 'ST-06') continue
    const days = timeToHireDays(candidate)
    if (days === null) continue
    const requisition = requisitionsById.get(candidate.requisitionId)
    const key = groupBy(candidate, requisition)
    groups.set(key, [...(groups.get(key) ?? []), days])
  }
  return Array.from(groups.entries())
    .map(([label, values]) => ({
      key: label,
      label,
      hiredCount: values.length,
      averageDays: Math.round(values.reduce((sum, v) => sum + v, 0) / values.length),
    }))
    .sort((a, b) => a.label.localeCompare(b.label))
}

const FUNNEL_COLUMNS: ReportTableColumn<FunnelRow>[] = [
  { get header() { return tx('Stage') }, value: (r) => r.label },
  { get header() { return tx('Candidates Reached') }, value: (r) => String(r.count), align: 'right' },
]

const TIME_TO_HIRE_COLUMNS: ReportTableColumn<TimeToHireRow>[] = [
  { get header() { return tx('Group') }, value: (r) => r.label },
  { get header() { return tx('Hired') }, value: (r) => String(r.hiredCount), align: 'right' },
  { get header() { return tx('Avg. Time to Hire (days)') }, value: (r) => String(r.averageDays), align: 'right' },
]

interface TimeToFillRow {
  requisitionId: string
  requisitionNumber: string
  position: string
  days: number
}

const TIME_TO_FILL_COLUMNS: ReportTableColumn<TimeToFillRow>[] = [
  { get header() { return tx('Requisition') }, value: (r) => r.requisitionNumber },
  { get header() { return tx('Position') }, value: (r) => r.position },
  { get header() { return tx('Time to Fill (days)') }, value: (r) => String(r.days), align: 'right' },
]

/** hr.md §16 / HR_OPERATIONS.md 9.4-F08 — pipeline funnel and time-to-hire, by position and department. */
export function RecruitmentFunnelReportPage() {
  const lang = useLang()
  const [candidates, setCandidates] = useState<Candidate[] | null>(null)
  const [requisitions, setRequisitions] = useState<Requisition[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    return recruitmentService.subscribeToCandidates(setCandidates, fail)
  }, [attempt, fail])

  useEffect(() => {
    return recruitmentService.subscribeToRequisitions(setRequisitions, fail)
  }, [attempt, fail])

  const requisitionsById = useMemo(
    () => new Map((requisitions ?? []).map((r) => [r.id, r])),
    [requisitions],
  )

  const funnelRows = useMemo(() => buildFunnelRows(candidates ?? []), [candidates, lang])

  const byPosition = useMemo(
    () => buildTimeToHireRows(candidates ?? [], requisitionsById, (c) => c.positionApplied),
    [candidates, requisitionsById, lang],
  )

  const byDepartment = useMemo(
    () =>
      buildTimeToHireRows(
        candidates ?? [],
        requisitionsById,
        (_c, requisition) =>
          requisition ? (DEPARTMENT_NAMES[requisition.departmentId] ?? requisition.departmentId) : tx('Unknown'),
      ),
    [candidates, requisitionsById, lang],
  )

  const byOutlet = useMemo(
    () =>
      buildTimeToHireRows(
        candidates ?? [],
        requisitionsById,
        (_c, requisition) => (requisition ? (OUTLET_NAMES[requisition.outletId] ?? requisition.outletId) : tx('Unknown')),
      ),
    [candidates, requisitionsById, lang],
  )

  const timeToFillRows = useMemo(
    () =>
      (requisitions ?? [])
        .map((r): TimeToFillRow | null => {
          const days = timeToFillDays(r)
          return days === null ? null : { requisitionId: r.id, requisitionNumber: r.requisitionNumber ?? r.id, position: r.position, days }
        })
        .filter((row): row is TimeToFillRow => row !== null),
    [requisitions, lang],
  )

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 print:max-w-full">
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Recruitment Funnel Report')}</h1>
          <p className="text-sm text-muted-foreground">{tx('Pipeline funnel and time-to-hire, by position and department.')}</p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-md border border-border bg-sunken px-3 py-2 text-sm font-medium text-foreground"
        >
          {tx('Print / Save as PDF')}
        </button>
      </div>

      {failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText={tx("Your role can't view candidates, which this report is built from.")}
        />
      ) : candidates === null || requisitions === null ? (
        <TableSkeleton columns={4} />
      ) : (
        <>
          <div>
            <h2 className="mb-2 text-sm font-medium text-muted-foreground">{tx('Pipeline Funnel')}</h2>
            {funnelRows.every((r) => r.count === 0) ? (
              <EmptyState title={tx('No candidates yet')} />
            ) : (
              <ReportTable columns={FUNNEL_COLUMNS} rows={funnelRows} rowKey={(r) => r.stage} />
            )}
          </div>

          <div>
            <h2 className="mb-2 text-sm font-medium text-muted-foreground">{tx('Time to Hire — by Position')}</h2>
            {byPosition.length === 0 ? (
              <EmptyState title={tx('No hires yet')} description={tx('Time-to-hire appears once a candidate reaches Hired.')} />
            ) : (
              <ReportTable columns={TIME_TO_HIRE_COLUMNS} rows={byPosition} rowKey={(r) => r.key} />
            )}
          </div>

          <div>
            <h2 className="mb-2 text-sm font-medium text-muted-foreground">{tx('Time to Hire — by Department')}</h2>
            {byDepartment.length === 0 ? (
              <EmptyState title={tx('No hires yet')} />
            ) : (
              <ReportTable columns={TIME_TO_HIRE_COLUMNS} rows={byDepartment} rowKey={(r) => r.key} />
            )}
          </div>

          <div>
            <h2 className="mb-2 text-sm font-medium text-muted-foreground">{tx('Time to Hire — by Outlet')}</h2>
            {byOutlet.length === 0 ? (
              <EmptyState title={tx('No hires yet')} />
            ) : (
              <ReportTable columns={TIME_TO_HIRE_COLUMNS} rows={byOutlet} rowKey={(r) => r.key} />
            )}
          </div>

          <div>
            <h2 className="mb-2 text-sm font-medium text-muted-foreground">{tx('Time to Fill — by Requisition')}</h2>
            <p className="mb-2 text-xs text-muted-foreground">{tx('employee-requisition.md §9 — approval to last opening filled.')}</p>
            {timeToFillRows.length === 0 ? (
              <EmptyState title={tx('No requisitions fully filled yet')} />
            ) : (
              <ReportTable columns={TIME_TO_FILL_COLUMNS} rows={timeToFillRows} rowKey={(r) => r.requisitionId} />
            )}
          </div>
        </>
      )}
    </div>
  )
}
