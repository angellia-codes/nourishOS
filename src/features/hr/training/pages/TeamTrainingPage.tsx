import { useEffect, useMemo, useState } from 'react'
import { Button, Card, CardContent, Input, Label, Select, StatusPill, Textarea } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadedCount, LoadError, PermissionGuard } from '@/components/shared'
import { DEPARTMENTS, PERMISSIONS, ROLES } from '@/constants'
import { useAuth, useEmployeeScope, useLoadState, useToast } from '@/hooks'
import { formatDate } from '@/utils'
import { subscribeToEmployeesInScope } from '@/features/hr/services/employeeService'
import * as trainingService from '../trainingService'
import {
  ASSIGNMENT_STATUS_ICON,
  ASSIGNMENT_STATUS_LABELS,
  ASSIGNMENT_STATUS_TONE,
  bilingual,
  formatDuration,
} from '../trainingFormat'
import { useLang, tx } from '@/lib/i18n'
import type { Employee, TrainingAssignment, TrainingTopic } from '@/types'

/**
 * training-module-spec-v1.0.md §6.2 — the manager's verification queue.
 *
 * Scope is the caller's own department, or any one Super Admin picks; the callable re-checks outlet and
 * department server-side (HR and Super Admin unscoped), so this list is UX,
 * not the guard.
 */
export function TeamTrainingPage() {
  useLang()
  const toast = useToast()
  const { profile } = useAuth()
  const isSuperAdmin = profile?.roleId === ROLES.SUPER_ADMIN
  const [pickedDepartment, setPickedDepartment] = useState('')
  const departmentId = pickedDepartment || profile?.departmentId || (isSuperAdmin ? DEPARTMENTS[0].id : undefined)
  const [assignments, setAssignments] = useState<TrainingAssignment[] | null>(null)
  const [topics, setTopics] = useState<TrainingTopic[]>([])
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')

  // RBAC.md §8 — own department, at the outlets this user may see.
  const [employees, setEmployees] = useState<Employee[]>([])
  const outletIds = useEmployeeScope()?.outletIds ?? null
  useEffect(() => {
    if (!departmentId) return
    return subscribeToEmployeesInScope({ departmentIds: [departmentId], outletIds }, (rows) =>
      setEmployees(rows.filter((employee) => employee.status === 'active')),
    )
  }, [departmentId, outletIds])
  const { failure, attempt, fail, retry } = useLoadState(departmentId)

  useEffect(() => {
    if (!departmentId) return
    return trainingService.subscribeToAssignmentsForDepartment(departmentId, setAssignments, fail)
  }, [departmentId, attempt, fail])

  useEffect(() => trainingService.subscribeToTrainingTopics(setTopics), [])

  const topicById = useMemo(() => new Map(topics.map((topic) => [topic.id, topic])), [topics])
  const employeeById = useMemo(() => new Map(employees.map((employee) => [employee.id, employee])), [employees])

  const rows = useMemo(
    () =>
      (assignments ?? []).filter(
        (assignment) =>
          assignment.topicId &&
          (!outletIds || !assignment.outletId || outletIds.includes(assignment.outletId)) &&
          (assignment.status === 'assigned' || assignment.status === 'locked') &&
          (!selectedEmployeeId || assignment.employeeId === selectedEmployeeId),
      ),
    [assignments, selectedEmployeeId, outletIds],
  )

  if (!departmentId) {
    return <EmptyState title={tx('No department on your profile')} description={tx('Ask HR to set your department.')} />
  }
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('Team Training')}</h1>
        <p className="text-sm text-muted-foreground">
          <LoadedCount ready={assignments !== null} failure={failure}>
            {isSuperAdmin
              ? tx('{rowsCount} outstanding topics.', { rowsCount: rows.length })
              : tx('{rowsCount} outstanding topics in your department.', { rowsCount: rows.length })}
          </LoadedCount>
        </p>
      </div>

      {isSuperAdmin && (
        <Select
          aria-label={tx('Department')}
          value={departmentId}
          onChange={(event) => {
            setPickedDepartment(event.target.value)
            setSelectedEmployeeId('')
            setEmployees([])
            setAssignments(null)
          }}
        >
          {DEPARTMENTS.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </Select>
      )}

      <Select
        aria-label={tx('Filter by employee')}
        value={selectedEmployeeId}
        onChange={(event) => setSelectedEmployeeId(event.target.value)}
      >
        <option value="">{tx('Everyone')}</option>
        {employees.map((employee) => (
          <option key={employee.id} value={employee.id}>
            {employee.fullName}
          </option>
        ))}
      </Select>

      {failure ? (
        <LoadError failure={failure} onRetry={retry} />
      ) : assignments === null ? (
        <ListSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          title={tx('Nothing outstanding')}
          description={
            selectedEmployeeId
              ? tx('Every topic issued to this person has been signed off.')
              : tx('Every topic issued to your team has been signed off.')
          }
        />
      ) : (
        rows.map((assignment) => (
          <VerificationRow
            key={assignment.id}
            assignment={assignment}
            employeeName={employeeById.get(assignment.employeeId)?.fullName ?? assignment.employeeId}
            topic={assignment.topicId ? topicById.get(assignment.topicId) : undefined}
            onDone={(message) => toast.success(message)}
            onError={(message) => toast.error(message)}
          />
        ))
      )}
    </div>
  )
}

function VerificationRow({
  assignment,
  employeeName,
  topic,
  onDone,
  onError,
}: {
  assignment: TrainingAssignment
  employeeName: string
  topic: TrainingTopic | undefined
  onDone: (message: string) => void
  onError: (message: string) => void
}) {
  const [open, setOpen] = useState(false)
  const lang = useLang()
  const [passed, setPassed] = useState(true)
  const [score, setScore] = useState('')
  const [notes, setNotes] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const isLocked = assignment.status === 'locked'

  async function handleVerify() {
    setBusy(true)
    try {
      const result = await trainingService.verifyTrainingCompletion({
        assignmentId: assignment.id,
        assessment: {
          passed,
          score: score.trim() ? Number(score) : null,
          notes: notes.trim() || null,
        },
      })
      onDone(
        result.unlocked > 0
          ? tx('Signed off — {unlocked} further topic{s} unlocked.', { unlocked: result.unlocked, s: result.unlocked === 1 ? '' : 's' })
          : tx('Signed off.'),
      )
      setOpen(false)
    } catch (error) {
      onError(error instanceof Error ? error.message : tx('Failed to sign off this training.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleOverride() {
    setBusy(true)
    try {
      await trainingService.overrideTrainingGate(assignment.id, reason.trim())
      onDone(tx('Gate overridden — the topic is now assigned.'))
      setOpen(false)
    } catch (error) {
      onError(error instanceof Error ? error.message : tx('Failed to override the gate.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-2 p-4">
        <button type="button" className="flex min-h-11 items-start gap-3 text-left" onClick={() => setOpen(!open)}>
          <div className="flex-1">
            <p className="font-medium text-foreground">{employeeName}</p>
            <p className="text-sm text-foreground">{topic ? bilingual(topic.title, lang) : assignment.topicId}</p>
            <p className="text-xs text-muted-foreground">
              {formatDuration(topic?.durationMinutes)}
              {assignment.dueAt ? ` ${tx('· due {dueAt}', { dueAt: formatDate(assignment.dueAt) })}` : ''}
            </p>
          </div>
          <StatusPill
            tone={ASSIGNMENT_STATUS_TONE[assignment.status]}
            icon={ASSIGNMENT_STATUS_ICON[assignment.status]}
            label={ASSIGNMENT_STATUS_LABELS[assignment.status]}
          />
        </button>

        {open && !isLocked && (
          <div className="flex flex-col gap-3 border-t border-border pt-3">
            <div className="flex gap-2">
              {[true, false].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={passed === value}
                  onClick={() => setPassed(value)}
                  className={`min-h-11 flex-1 rounded-lg border text-sm font-medium transition-colors duration-150 ${
                    passed === value
                      ? value
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-status-rejected bg-status-rejected text-status-rejected-foreground'
                      : 'border-border text-foreground hover:border-primary/50'
                  }`}
                >
                  {value ? tx('Passed') : tx('Not yet')}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`score-${assignment.id}`}>{tx('Score (optional, 1–10)')}</Label>
              <Input
                id={`score-${assignment.id}`}
                type="number"
                min="1"
                max="10"
                value={score}
                onChange={(event) => setScore(event.target.value)}
              />
            </div>

            <Textarea
              aria-label={tx('Notes')}
              placeholder={tx('Notes (optional)')}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />

            <Button disabled={busy} onClick={() => void handleVerify()}>
              {busy ? tx('Saving…') : tx('Sign off')}
            </Button>
          </div>
        )}

        {open && isLocked && (
          <div className="flex flex-col gap-3 border-t border-border pt-3">
            <p className="text-xs text-muted-foreground">
              {tx('Locked behind its prerequisites. HR can force it open — the reason is recorded on the assignment and in the audit log.')}
            </p>
            <PermissionGuard
              permission={PERMISSIONS.TRAINING_MANAGE}
              fallback={<p className="text-xs text-muted-foreground">{tx('Ask HR to override the gate.')}</p>}
            >
              <Textarea
                aria-label={tx('Override reason')}
                placeholder={tx('Why is this being issued early?')}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
              <Button variant="secondary" disabled={busy || !reason.trim()} onClick={() => void handleOverride()}>
                {busy ? tx('Saving…') : tx('Override gate')}
              </Button>
            </PermissionGuard>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
