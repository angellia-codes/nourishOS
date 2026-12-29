import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ListChecks, Plus } from 'lucide-react'
import { Badge, Button, Card, CardContent, Select, StatusPill, Tabs, TabPanel } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadedCount, LoadError } from '@/components/shared'
import { useAuth, useLoadState } from '@/hooks'
import { tx, useLang, txServer } from '@/lib/i18n'
import { codeLabel } from '@/constants/statuses'
import { taskService } from '@/services/shared'
import { formatDate, isPast } from '@/utils'
import {
  TASK_PRIORITY_VARIANT,
  TASK_STATUS_ICON,
  TASK_STATUS_LABELS,
  TASK_STATUS_TONE,
  TASK_TYPE_LABELS,
  isTerminal,
} from '../taskFormat'
import type { Task } from '@/types'

type TabValue = 'mine' | 'assigned'

/**
 * communications.md §6, backed by the shared Task Engine — this page is the
 * first surface for tasks the HR, Operations and Incident modules have been
 * creating all along.
 *
 * Two queries, not one: `assignedTo array-contains me` and `assignedBy == me`
 * are the two branches of the tasks read rule, and a single broader query would
 * return rows that fail it and kill the whole subscription.
 */
export function TaskListPage() {
  useLang()
  const navigate = useNavigate()
  const { user } = useAuth()
  const uid = user?.uid ?? null

  const [tab, setTab] = useState<TabValue>('mine')
  const [mine, setMine] = useState<Task[] | null>(null)
  const [assigned, setAssigned] = useState<Task[] | null>(null)
  const [showDone, setShowDone] = useState('open')
  const { failure: mineFailure, attempt: mineAttempt, fail: failMine, retry: retryMine } = useLoadState()
  const {
    failure: assignedFailure,
    attempt: assignedAttempt,
    fail: failAssigned,
    retry: retryAssigned,
  } = useLoadState()

  useEffect(() => {
    if (!uid) return
    return taskService.subscribeToMyTasks(uid, setMine, failMine)
  }, [uid, mineAttempt, failMine])

  useEffect(() => {
    if (!uid) return
    return taskService.subscribeToTasksAssignedByMe(uid, setAssigned, failAssigned)
  }, [uid, assignedAttempt, failAssigned])

  const rows = tab === 'mine' ? mine : assigned
  const failure = tab === 'mine' ? mineFailure : assignedFailure
  const visible = useMemo(
    () => (rows ?? []).filter((task) => (showDone === 'all' ? true : !isTerminal(task.taskStatus))),
    [rows, showDone],
  )

  const openCount = (mine ?? []).filter((task) => !isTerminal(task.taskStatus)).length

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Tasks')}</h1>
          <p className="text-sm text-muted-foreground">
            <LoadedCount ready={mine !== null} failure={mineFailure}>
              {tx('{openCount} open task{s} assigned to you', { openCount, s: openCount === 1 ? '' : 's' })}
            </LoadedCount>
          </p>
        </div>
        <Button onClick={() => navigate('/communications/tasks/new')}>
          <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
          {tx('New Task')}
        </Button>
      </div>

      <Tabs
        value={tab}
        onValueChange={(next) => setTab(next as TabValue)}
        items={[
          { value: 'mine', label: tx('Assigned to me') },
          { value: 'assigned', label: tx('Assigned by me') },
        ]}
      />

      <div className="sm:max-w-xs">
        <Select aria-label={tx('Filter by state')} value={showDone} onChange={(e) => setShowDone(e.target.value)}>
          <option value="open">{tx('Open only')}</option>
          <option value="all">{tx('Everything')}</option>
        </Select>
      </div>

      <TabPanel value={tab} activeValue={tab}>
        {failure ? (
          <LoadError failure={failure} onRetry={tab === 'mine' ? retryMine : retryAssigned} />
        ) : rows === null ? (
          <ListSkeleton />
        ) : visible.length === 0 && rows.length > 0 ? (
          <EmptyState
            icon={<ListChecks className="h-8 w-8" aria-hidden="true" />}
            title={tx('No open tasks')}
            description={tx('Everything here is finished.')}
            action={
              <Button variant="secondary" onClick={() => setShowDone('all')}>
                {tx('Show finished tasks')}
              </Button>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<ListChecks className="h-8 w-8" aria-hidden="true" />}
            title={tab === 'mine' ? tx('Nothing assigned to you') : tx('You have not assigned anything')}
            description={
              tab === 'mine'
                ? tx('Tasks from HR, Operations and anyone who assigns you work land here.')
                : tx('Tasks you create for other people are listed here.')
            }
          />
        ) : (
          <div className="flex flex-col gap-2">
            {visible.map((task) => {
              const overdue = !isTerminal(task.taskStatus) && isPast(task.dueDate)
              return (
                <Card key={task.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <button
                      type="button"
                      onClick={() => navigate(`/communications/tasks/${task.id}`)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-medium text-foreground">{txServer(task.title)}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {TASK_TYPE_LABELS[task.taskType]} · {task.sourceModule}
                        {task.dueDate && (
                          <span className={overdue ? 'text-status-rejected' : undefined}>
                            {' '}{tx('· due {dueDate}', { dueDate: formatDate(task.dueDate) })}
                          </span>
                        )}
                      </p>
                    </button>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Badge variant={TASK_PRIORITY_VARIANT[task.priority]}>{codeLabel(task.priority)}</Badge>
                      <StatusPill
                        tone={overdue ? 'error' : TASK_STATUS_TONE[task.taskStatus]}
                        icon={TASK_STATUS_ICON[overdue ? 'overdue' : task.taskStatus]}
                        label={overdue ? tx('Overdue') : TASK_STATUS_LABELS[task.taskStatus]}
                      />
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </TabPanel>
    </div>
  )
}
