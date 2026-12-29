import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Circle, ClipboardCheck, FileText, Minus, type LucideIcon } from 'lucide-react'
import { Button, Card, CardContent, Select, StatusPill } from '@/components/ui'
import { DetailSkeleton, EmptyState, LoadError, PermissionGuard } from '@/components/shared'
import { PERMISSIONS } from '@/constants'
import { useLoadState, usePermissions, useToast } from '@/hooks'
import { tx, txMap, useLang, txServer } from '@/lib/i18n'
import { TASK_STATUS_LABELS } from '@/features/communications/tasks/taskFormat'
import * as offboardingService from '../offboardingService'
import type { DocumentChecklistItem, OffboardingChecklist, Task } from '@/types'

const LIST_ROUTE = '/hr/offboarding'

const TIER_SECTIONS: Array<{ tier: DocumentChecklistItem['tier']; title: string; description: string }> = [
  { tier: 'mandatory', get title() { return tx('Required') }, get description() { return tx('All of these must be received before offboarding can close.') } },
  { tier: 'optional', get title() { return tx('Optional') }, get description() { return tx('Collected if available. Never blocks.') } },
]

const ITEM_STATUS_LABELS: Record<DocumentChecklistItem['status'], string> = txMap({
  pending: 'Pending',
  received: 'Received',
  notApplicable: 'N/A',
})

const ITEM_STATUS_ICON: Record<DocumentChecklistItem['status'], LucideIcon> = {
  pending: Circle,
  received: Check,
  notApplicable: Minus,
}

/** employee-onboarding-exit-checklist.md §5 — the F01 OUT checklist for one exit. */
export function OffboardingChecklistPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { can } = usePermissions()
  const { checklistId } = useParams<{ checklistId: string }>()

  const [checklist, setChecklist] = useState<OffboardingChecklist | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!checklistId) return
    const [row, taskRows] = await Promise.all([
      offboardingService.getOffboardingChecklist(checklistId),
      offboardingService.listOffboardingTasks(checklistId),
    ])
    setChecklist(row)
    setTasks(taskRows)
    setLoading(false)
  }, [checklistId])
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    load().catch(fail)
  }, [load, attempt, fail])

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-3xl" />

  if (loading) return <DetailSkeleton className="max-w-3xl" />

  if (!checklist || !checklistId) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          title={tx('Not found')}
          description={tx('That offboarding checklist no longer exists.')}
          action={
            <Button variant="secondary" onClick={() => navigate(LIST_ROUTE)}>
              {tx('Back to offboarding')}
            </Button>
          }
        />
      </div>
    )
  }

  const id = checklistId
  const row = checklist
  const canManage = can(PERMISSIONS.EMPLOYEES_UPDATE)
  const outstanding = row.documentChecklist.filter((item) => item.tier === 'mandatory' && item.status === 'pending')

  async function handleItemChange(itemNumber: number, itemStatus: DocumentChecklistItem['status']) {
    setBusy(true)
    try {
      await offboardingService.updateOffboardingItem({ checklistId: id, itemNumber, itemStatus })
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not update that item.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleComplete() {
    setBusy(true)
    try {
      await offboardingService.completeOffboarding(id)
      toast.success(tx('Offboarding complete.'))
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not close the checklist.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => navigate(LIST_ROUTE)} aria-label={tx('Back to offboarding')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-foreground">{row.employeeName}</h1>
            <p className="text-sm text-muted-foreground">
              {tx('Last day {lastWorkingDate} · {value}', { lastWorkingDate: row.lastWorkingDate, value: row.status === 'completed' ? tx('Complete') : tx('{outstandingCount} required outstanding', { outstandingCount: outstanding.length }) })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <PermissionGuard permission={PERMISSIONS.EXIT_INTERVIEWS_VIEW}>
            {row.exitInterviewId ? (
              <StatusPill tone="success" icon={Check} label={tx('Exit interview done')} />
            ) : (
              <Button variant="secondary" onClick={() => navigate(`/hr/offboarding/${id}/exit-interview`)}>
                <ClipboardCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {tx('Conduct exit interview')}
              </Button>
            )}
          </PermissionGuard>
          {row.status === 'completed' && (
            <Button variant="secondary" onClick={() => navigate(`/hr/offboarding/${id}/statement`)}>
              <FileText className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tx('Clearance statement')}
            </Button>
          )}
        </div>
      </div>

      <p className="rounded-md bg-sunken p-3 text-xs text-muted-foreground">
        {tx('Upload scans, not originals — HR photocopies and returns the original document straight away.')}
      </p>

      {TIER_SECTIONS.map((section) => {
        const items = row.documentChecklist.filter((item) => item.tier === section.tier)
        if (items.length === 0) return null

        return (
          <section key={section.tier} className="flex flex-col gap-2">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{section.title}</h2>
              <p className="text-xs text-muted-foreground">{section.description}</p>
            </div>

            {items.map((item) => (
              <Card key={item.itemNumber}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <p className="text-sm text-foreground">
                    <span className="font-mono text-xs text-muted-foreground">{item.itemNumber}. </span>
                    {tx(item.label)}
                  </p>

                  <div className="flex shrink-0 items-center gap-2">
                    <StatusPill
                      tone={item.status === 'received' ? 'success' : item.status === 'notApplicable' ? 'neutral' : 'draft'}
                      icon={ITEM_STATUS_ICON[item.status]}
                      label={ITEM_STATUS_LABELS[item.status]}
                    />
                    {canManage && row.status !== 'completed' && (
                      <Select
                        aria-label={tx('Status for item {itemNumber}', { itemNumber: item.itemNumber })}
                        value={item.status}
                        disabled={busy}
                        onChange={(e) => handleItemChange(item.itemNumber, e.target.value as DocumentChecklistItem['status'])}
                      >
                        <option value="pending">{tx('Pending')}</option>
                        <option value="received">{tx('Received')}</option>
                        <option value="notApplicable">N/A</option>
                      </Select>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </section>
        )
      })}

      <section className="flex flex-col gap-2">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{tx('Tasks')}</h2>
          <p className="text-xs text-muted-foreground">
            {row.handoverRequired
              ? tx('Includes a Task/Work Reassignment Review — this role is backoffice or supervisor level and above.')
              : tx('No Task/Work Reassignment Review — this role is floor/service staff.')}
          </p>
        </div>
        {tasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tx('No tasks visible to you for this checklist.')}</p>
        ) : (
          tasks.map((task) => (
            <Card key={task.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3">
                <p className="text-sm text-foreground">{txServer(task.title)}</p>
                <StatusPill
                  tone={task.taskStatus === 'completed' ? 'success' : 'draft'}
                  icon={task.taskStatus === 'completed' ? Check : Circle}
                  label={TASK_STATUS_LABELS[task.taskStatus]}
                />
              </CardContent>
            </Card>
          ))
        )}
      </section>

      {canManage && row.status !== 'completed' && (
        <div className="flex justify-end">
          <Button onClick={handleComplete} disabled={outstanding.length > 0} loading={busy}>
            {outstanding.length > 0 ? tx('{outstandingCount} required outstanding', { outstandingCount: outstanding.length }) : tx('Close offboarding')}
          </Button>
        </div>
      )}
    </div>
  )
}
