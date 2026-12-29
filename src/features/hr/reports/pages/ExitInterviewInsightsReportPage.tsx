import { useEffect, useState } from 'react'
import { useLoadState } from '@/hooks'
import { EmptyState, LoadError, ReportTable, type ReportTableColumn, TableSkeleton } from '@/components/shared'
import { EXIT_REASON_LABELS } from '@/constants/exitInterview'
import * as offboardingService from '@/features/hr/offboarding/offboardingService'
import type { ExitInterviewInsights } from '@/features/hr/offboarding/offboardingService'
import { tx, useLang } from '@/lib/i18n'

interface ReasonRow {
  reason: string
  count: number
}

interface TrendRow {
  month: string
  average: number
  count: number
}

const REASON_COLUMNS: ReportTableColumn<ReasonRow>[] = [
  { get header() { return tx('Exit Reason') }, value: (r) => r.reason },
  { get header() { return tx('Count') }, value: (r) => String(r.count), align: 'right' },
]

const TREND_COLUMNS: ReportTableColumn<TrendRow>[] = [
  { get header() { return tx('Month') }, value: (r) => r.month },
  { get header() { return tx('Avg. Company Satisfaction') }, value: (r) => r.average.toFixed(2), align: 'right' },
  { get header() { return tx('Responses') }, value: (r) => String(r.count), align: 'right' },
]

/**
 * exit-interview.md §6 — aggregate-only, via getExitInterviewInsights rather
 * than a direct exitInterviews subscription like the other 9 HR reports:
 * individual records stay hrManager/superAdmin-only, and the §6 minimum-N
 * safeguard (managers with <3 linked interviews are omitted) is enforced
 * server-side, not something a client-side aggregation could honor safely.
 */
export function ExitInterviewInsightsReportPage() {
  useLang()
  const [insights, setInsights] = useState<ExitInterviewInsights | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    offboardingService
      .getExitInterviewInsights()
      .then(setInsights)
      .catch(fail)
  }, [attempt, fail])

  if (failure || !insights) {
    return (
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <h1 className="text-xl font-semibold text-foreground">{tx('Exit Interview Insights')}</h1>
        {failure ? (
          <LoadError
            failure={failure}
            onRetry={retry}
            deniedText={tx('Exit interview insights are limited to HR and above.')}
          />
        ) : (
          <TableSkeleton columns={2} />
        )}
      </div>
    )
  }

  const reasonRows: ReasonRow[] = Object.entries(insights.turnoverReasonBreakdown).map(([reason, count]) => ({
    reason: EXIT_REASON_LABELS[reason as keyof typeof EXIT_REASON_LABELS] ?? reason,
    count,
  }))

  const managerRows = Object.entries(insights.managerRatingAverages)

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('Exit Interview Insights')}</h1>
        <p className="text-sm text-muted-foreground">
          {tx('{totalInterviews} exit interview{s} recorded.', { totalInterviews: insights.totalInterviews, s: insights.totalInterviews === 1 ? '' : 's' })}
        </p>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">{tx('Voluntary vs. Involuntary')}</h2>
        <p className="text-sm text-foreground">
          {tx('{voluntary} voluntary · {involuntary} involuntary · {value}% voluntary rate', { voluntary: insights.resignationCategory.voluntary, involuntary: insights.resignationCategory.involuntary, value: (insights.resignationCategory.voluntaryRate * 100).toFixed(0) })}
        </p>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">{tx('Turnover Reason Breakdown')}</h2>
        {reasonRows.length === 0 ? (
          <EmptyState title={tx('No exit interviews yet')} />
        ) : (
          <ReportTable columns={REASON_COLUMNS} rows={reasonRows} rowKey={(r) => r.reason} />
        )}
      </div>

      <div>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">{tx('Company Satisfaction Trend')}</h2>
        {insights.companySatisfactionTrend.length === 0 ? (
          <EmptyState title={tx('No ratings yet')} />
        ) : (
          <ReportTable columns={TREND_COLUMNS} rows={insights.companySatisfactionTrend} rowKey={(r) => r.month} />
        )}
      </div>

      <div>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">{tx('Manager Ratings')}</h2>
        <p className="mb-2 text-xs text-muted-foreground">
          {tx('Only managers with 3 or more linked exit interviews are shown (exit-interview.md §6 safeguard).')}
        </p>
        {managerRows.length === 0 ? (
          <EmptyState title={tx('No manager has reached the 3-interview threshold yet')} />
        ) : (
          <ul className="flex flex-col gap-1">
            {managerRows.map(([managerId, stats]) => (
              <li key={managerId} className="flex items-center justify-between rounded border border-border px-3 py-2 text-sm">
                <span className="font-mono text-xs text-muted-foreground">{managerId}</span>
                <span>
                  {tx('{value} avg · {interviewCount} interviews', { value: stats.average.toFixed(2), interviewCount: stats.interviewCount })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
