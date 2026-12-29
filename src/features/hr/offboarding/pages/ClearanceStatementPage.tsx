import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useLoadState } from '@/hooks'
import { Check, Lock, Minus } from 'lucide-react'
import { DetailSkeleton, EmptyState, LoadError } from '@/components/shared'
import { tx, useLang, txServer } from '@/lib/i18n'
import { TASK_STATUS_LABELS } from '@/features/communications/tasks/taskFormat'
import * as offboardingService from '../offboardingService'
import type { OffboardingChecklist, Task } from '@/types'

/**
 * §5 item 2 — "Employee Clearance Statement Form", generated rather than
 * collected: a read-only summary of the completed checklist, printed via the
 * browser (same window.print() convention as RecruitmentFunnelReportPage —
 * no PDF library in this app). No exit interview content appears here even
 * though its completion is shown: individual records stay hrManager/superAdmin-only
 * per exit-interview.md §4, and this page is reachable by anyone who can
 * view the offboarding checklist (isHrOrAbove — GM/Director included).
 */
export function ClearanceStatementPage() {
  useLang()
  const { checklistId } = useParams<{ checklistId: string }>()
  const [checklist, setChecklist] = useState<OffboardingChecklist | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    if (!checklistId) return
    setLoading(true)
    Promise.all([offboardingService.getOffboardingChecklist(checklistId), offboardingService.listOffboardingTasks(checklistId)])
      .then(([row, taskRows]) => {
        setChecklist(row)
        setTasks(taskRows)
      })
      .catch(fail)
      .finally(() => setLoading(false))
  }, [checklistId, attempt, fail])

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-2xl" />

  if (loading) return <DetailSkeleton className="max-w-2xl" />

  if (!checklist) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState title={tx('Not found')} description={tx('That offboarding checklist no longer exists.')} />
      </div>
    )
  }

  if (checklist.status !== 'completed') {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Lock className="h-8 w-8" aria-hidden="true" />}
          title={tx('Not ready yet')}
          description={tx('The clearance statement is available once the offboarding checklist is closed.')}
        />
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 print:max-w-full">
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Employee Clearance Statement')}</h1>
          <p className="text-sm text-muted-foreground">{checklist.employeeName}</p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-md border border-border bg-sunken px-3 py-2 text-sm font-medium text-foreground"
        >
          {tx('Print / Save as PDF')}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-md border border-border p-4 text-sm">
        <div>
          <p className="text-muted-foreground">{tx('Employee')}</p>
          <p className="font-medium text-foreground">{checklist.employeeName}</p>
        </div>
        <div>
          <p className="text-muted-foreground">{tx('Last working date')}</p>
          <p className="font-medium text-foreground">{checklist.lastWorkingDate}</p>
        </div>
        <div>
          <p className="text-muted-foreground">{tx('Completed')}</p>
          <p className="font-medium text-foreground">{checklist.completedAt ?? '—'}</p>
        </div>
        <div>
          <p className="text-muted-foreground">{tx('Exit interview')}</p>
          <p className="font-medium text-foreground">{checklist.exitInterviewId ? tx('Completed') : tx('Not recorded')}</p>
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">{tx('Documents')}</h2>
        <ul className="flex flex-col gap-1">
          {checklist.documentChecklist.map((item) => (
            <li key={item.itemNumber} className="flex items-center justify-between rounded border border-border px-3 py-2 text-sm">
              <span>{tx(item.label)}</span>
              <span className="flex items-center gap-1 text-muted-foreground">
                {item.status === 'received' ? <Check className="h-4 w-4" aria-hidden="true" /> : <Minus className="h-4 w-4" aria-hidden="true" />}
                {item.status === 'received' ? tx('Received') : tx('Pending')}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">{tx('Clearance Tasks')}</h2>
        {tasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tx('No tasks visible to you for this checklist.')}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {tasks.map((task) => (
              <li key={task.id} className="flex items-center justify-between rounded border border-border px-3 py-2 text-sm">
                <span>{txServer(task.title)}</span>
                <span className="text-muted-foreground">{TASK_STATUS_LABELS[task.taskStatus]}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
