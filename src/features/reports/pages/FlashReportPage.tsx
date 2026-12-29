import { useEffect, useState } from 'react'
import {
  Briefcase,
  CalendarClock,
  FileSignature,
  KanbanSquare,
  ListTodo,
  RefreshCw,
  TriangleAlert,
  UserPlus,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui'
import { LoadedCount, LoadError, MetricTile } from '@/components/shared'
import { HR_REPORT_ROLES } from '@/constants'
import { useAuth, useLoadState, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import * as reportService from '../reportService'
import type { FlashReport } from '../reportService'

/**
 * GM Flash Report — HR_OPERATIONS.md Epic E12-US01's manual trigger, and the
 * page that replaces the top-level Reports placeholder.
 *
 * The same figures go out automatically every Monday 07:00 via
 * `sendFlashReport`; this is the "generate it now" view of that job, so it
 * calls the same server-side aggregation rather than recomputing client-side.
 * PDF export is the browser's own print dialog, the convention the ten HR
 * reports already set — there is still no PDF library in this app.
 */
export function FlashReportPage() {
  useLang()
  const { profile } = useAuth()
  const canViewHrReports = profile ? (HR_REPORT_ROLES as readonly string[]).includes(profile.roleId) : false

  const [report, setReport] = useState<FlashReport | null>(null)
  const { failure, fail, retry } = useLoadState()
  const toast = useToast()
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    retry()
    try {
      const { report: generated } = await reportService.generateFlashReport()
      setReport(generated)
    } catch (err) {
      fail(err)
      // With figures already on screen the page keeps them, so say the refresh failed.
      if (report) toast.error(tx('Could not refresh the report.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  if (failure && !report) return <LoadError failure={failure} onRetry={load} className="max-w-4xl" />

  const compliance =
    !report || report.departmentsExpected === 0
      ? '—'
      : `${report.departmentsReportedToday}/${report.departmentsExpected}`

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 print:max-w-full">
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('GM Flash Report')}</h1>
          <p className="text-sm text-muted-foreground">
            {tx('Weekly operations summary{value}. Sent automatically every Monday at 07:00.', { value: report && ` ${tx('for {generatedFor}', { generatedFor: report.generatedFor })}` })}
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" disabled={loading} onClick={load}>
            <RefreshCw className="mr-1 h-4 w-4" aria-hidden="true" />
            {tx('Regenerate')}
          </Button>
          <Button type="button" variant="secondary" disabled={!report} onClick={() => window.print()}>
            {tx('Print / Save as PDF')}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <MetricTile
          label={tx('Active headcount')}
          value={report?.activeHeadcount ?? null}
          icon={Users}
          to={canViewHrReports ? '/hr/reports/active-employees' : undefined}
        />
        <MetricTile label={tx('New hires (7 days)')} value={report?.newHiresLast7Days ?? null} icon={UserPlus} />
        <MetricTile label={tx('Open requisitions')} value={report?.openRequisitions ?? null} icon={Briefcase} />
        <MetricTile label={tx('Active projects')} value={report?.activeProjects ?? null} icon={KanbanSquare} />
        <MetricTile label={tx('Open issues')} value={report?.openIssueCount ?? null} icon={ListTodo} />
        <MetricTile label={tx('Escalated 5+ days')} value={report?.escalatedTaskCount ?? null} icon={TriangleAlert} />
        <MetricTile label={tx('Contracts due (30d)')} value={report?.contractsDueIn30Days ?? null} icon={FileSignature} />
        <MetricTile label={tx('Probations due (30d)')} value={report?.probationsDueIn30Days ?? null} icon={CalendarClock} />
      </div>

      <div>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">{tx('Daily update compliance today')}</h2>
        <p className="text-sm text-foreground">
          <LoadedCount ready={report !== null}>{tx('{compliance} departments reported.', { compliance })}</LoadedCount>
        </p>
      </div>
    </div>
  )
}
