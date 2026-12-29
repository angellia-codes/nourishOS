import { APPROVAL_ACTION_LABELS, codeLabel } from '@/constants/statuses'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, UserPlus, X } from 'lucide-react'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  StatusPill,
  Textarea,
  Timeline,
  TimelineItem,
} from '@/components/ui'
import {
  DetailSkeleton,
  EmptyState,
  ErrorMessage,
  FieldsSkeleton,
  FileList,
  FileUpload,
  LoadError,
  PermissionGuard,
} from '@/components/shared'
import { COLLECTIONS, DEPARTMENTS, OUTLETS, PERMISSIONS } from '@/constants'
import { CONTRACT_TYPE_LABELS } from '@/constants/hr'
import { useAuth, useFirestoreQuery, useLoadState, usePermissions, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { where, orderBy } from '@/services/firestore'
import { ApiError } from '@/services/api'
import { approvalService, userService } from '@/services/shared'
import { formatDateTime } from '@/utils'
import * as recruitmentService from '../recruitmentService'
import {
  CANDIDATE_STAGE_ICON,
  CANDIDATE_STAGE_TONE,
  EMPLOYMENT_TYPE_LABELS,
  REQUISITION_STATUS_ICON,
  REQUISITION_STATUS_LABELS,
  REQUISITION_STATUS_TONE,
  REQUISITION_TYPE_LABELS,
} from '../recruitmentFormat'
import { CANDIDATE_STAGE_LABELS, type ApprovalHistoryEntry, type ApprovalRequest, type Candidate, type FileMetadata, type Requisition, type RequisitionCompensation } from '@/types'

const HISTORY_VARIANT: Record<string, 'default' | 'success' | 'warning' | 'error'> = {
  approve: 'success',
  approve_override: 'success',
  reject: 'error',
  returnForRevision: 'warning',
}

const LIST_ROUTE = '/recruitment/requisitions'
const OUTLET_NAMES: Record<string, string> = Object.fromEntries(OUTLETS.map((outlet) => [outlet.id, outlet.name]))
const DEPARTMENT_NAMES: Record<string, string> = Object.fromEntries(
  DEPARTMENTS.map((department) => [department.id, department.name]),
)

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm text-foreground">{value}</p>
    </div>
  )
}

/**
 * One requisition: its fields, where it is in the approval chain, and the
 * candidates raised against it. Submit and Cancel live here rather than on the
 * form, because both are transitions rather than edits.
 */
export function RequisitionDetailPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { profile } = useAuth()
  const { can } = usePermissions()
  const { requisitionId } = useParams<{ requisitionId: string }>()

  const [requisition, setRequisition] = useState<Requisition | null>(null)
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [cancelReason, setCancelReason] = useState('')

  const [approvalRequest, setApprovalRequest] = useState<ApprovalRequest | null>(null)
  const [approvalHistory, setApprovalHistory] = useState<ApprovalHistoryEntry[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [rejecting, setRejecting] = useState(false)
  const [decisionComment, setDecisionComment] = useState('')
  const [decisionBusy, setDecisionBusy] = useState(false)

  const load = useCallback(async () => {
    if (!requisitionId) return
    const row = await recruitmentService.getRequisition(requisitionId)
    setRequisition(row)
    if (row) {
      setCandidates(await recruitmentService.listCandidatesForRequisition(requisitionId))
    }
    setLoading(false)
  }, [requisitionId])
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    load().catch(fail)
  }, [load, attempt, fail])

  const approvalRequestId = requisition?.approvalRequestId ?? null

  const loadApprovalHistory = useCallback(() => {
    if (!approvalRequestId) return
    approvalService.getApprovalHistory(approvalRequestId).then(setApprovalHistory).catch(() => undefined)
  }, [approvalRequestId])

  useEffect(() => {
    if (!approvalRequestId) {
      setApprovalRequest(null)
      setApprovalHistory([])
      return
    }
    loadApprovalHistory()
    return approvalService.subscribeToApprovalRequest(approvalRequestId, setApprovalRequest)
  }, [approvalRequestId, loadApprovalHistory])

  useEffect(() => {
    return userService.subscribeToDirectory(
      (users) => setNames(Object.fromEntries(users.map((entry) => [entry.uid, entry.displayName]))),
      () => setNames({}),
    )
  }, [])

  // Compensation — employee-requisition.md §3-C, hrManager/generalManager/director/superAdmin only.
  const [compensation, setCompensation] = useState<RequisitionCompensation | null>(null)
  const [loadingCompensation, setLoadingCompensation] = useState(false)
  const [showCompensationForm, setShowCompensationForm] = useState(false)
  const [compensationForm, setCompensationForm] = useState({
    salaryMin: '',
    salaryMax: '',
    positionAllowance: '',
    phoneAllowance: '',
    transportationAllowance: '',
  })
  const [savingCompensation, setSavingCompensation] = useState(false)
  const [compensationError, setCompensationError] = useState<string | null>(null)

  useEffect(() => {
    if (!requisitionId || !can(PERMISSIONS.RECRUITMENT_VIEW_COMPENSATION)) return
    let cancelled = false
    setLoadingCompensation(true)
    recruitmentService
      .getRequisitionCompensation(requisitionId)
      .then((result) => {
        if (cancelled) return
        setCompensation(result)
        setLoadingCompensation(false)
      })
      .catch(() => {
        if (cancelled) return
        setCompensationError(tx('Failed to load compensation.'))
        setLoadingCompensation(false)
      })
    return () => {
      cancelled = true
    }
  }, [requisitionId, can])

  function openCompensationForm() {
    setCompensationForm({
      salaryMin: compensation?.salaryMin != null ? String(compensation.salaryMin) : '',
      salaryMax: compensation?.salaryMax != null ? String(compensation.salaryMax) : '',
      positionAllowance: compensation?.positionAllowance != null ? String(compensation.positionAllowance) : '',
      phoneAllowance: compensation?.phoneAllowance != null ? String(compensation.phoneAllowance) : '',
      transportationAllowance:
        compensation?.transportationAllowance != null ? String(compensation.transportationAllowance) : '',
    })
    setCompensationError(null)
    setShowCompensationForm(true)
  }

  async function handleSaveCompensation() {
    if (!requisitionId || savingCompensation) return
    setSavingCompensation(true)
    setCompensationError(null)
    try {
      await recruitmentService.updateRequisitionCompensation(requisitionId, {
        salaryMin: Number(compensationForm.salaryMin) || 0,
        salaryMax: Number(compensationForm.salaryMax) || 0,
        positionAllowance: compensationForm.positionAllowance ? Number(compensationForm.positionAllowance) : undefined,
        phoneAllowance: compensationForm.phoneAllowance ? Number(compensationForm.phoneAllowance) : undefined,
        transportationAllowance: compensationForm.transportationAllowance
          ? Number(compensationForm.transportationAllowance)
          : undefined,
      })
      const result = await recruitmentService.getRequisitionCompensation(requisitionId)
      setCompensation(result)
      setShowCompensationForm(false)
      toast.success(tx('Compensation updated.'))
    } catch (error) {
      setCompensationError(error instanceof ApiError ? error.message : tx('Something went wrong. Please try again.'))
    } finally {
      setSavingCompensation(false)
    }
  }

  const { data: attachments } = useFirestoreQuery<FileMetadata>(
    COLLECTIONS.FILES,
    requisitionId
      ? [
          where('resourceType', '==', 'requisitionAttachment'),
          where('resourceId', '==', requisitionId),
          where('fileStatus', '==', 'available'),
          orderBy('createdAt', 'desc'),
        ]
      : [],
    [requisitionId],
  )

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-3xl" />

  if (loading) return <DetailSkeleton className="max-w-3xl" />

  if (!requisition || !requisitionId) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          title={tx('Not found')}
          description={tx('That requisition no longer exists.')}
          action={
            <Button variant="secondary" onClick={() => navigate(LIST_ROUTE)}>
              {tx('Back to requisitions')}
            </Button>
          }
        />
      </div>
    )
  }

  // A const narrowed by the guard above re-widens inside these closures, so the
  // id is pulled into a plain local first (see CLAUDE.md § frontend gotchas).
  const id = requisitionId
  const isOwner = requisition.createdBy === profile?.uid
  const canManage = can(PERMISSIONS.RECRUITMENT_UPDATE)
  const canAct = isOwner || canManage

  async function handleSubmit() {
    setBusy(true)
    try {
      const { requisitionNumber } = await recruitmentService.submitRequisition(id)
      toast.success(tx('{requisitionNumber} submitted for approval.', { requisitionNumber }))
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not submit.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleCancel(confirm: boolean) {
    setBusy(true)
    try {
      await recruitmentService.cancelRequisition(id, cancelReason.trim(), confirm)
      toast.success(tx('Requisition cancelled.'))
      await load()
      setConfirmingCancel(false)
    } catch (error) {
      // The server refuses once, with a message about live candidates; the
      // second press passes confirm and goes through.
      toast.error(error instanceof Error ? error.message : tx('Could not cancel.'))
    } finally {
      setBusy(false)
    }
  }

  const canAddCandidates = requisition.status === 'approved' && can(PERMISSIONS.RECRUITMENT_CREATE)

  const canDecide =
    approvalRequest != null &&
    approvalService.canActOnApprovalRequest(
      approvalRequest,
      profile ? { uid: profile.uid, roleId: profile.roleId, outletId: profile.outletId } : null,
    )

  async function handleApprove() {
    if (!approvalRequestId) return
    setDecisionBusy(true)
    try {
      await approvalService.approveStep({ approvalRequestId, comments: decisionComment.trim() || undefined })
      toast.success(tx('Approved.'))
      setDecisionComment('')
      setRejecting(false)
      loadApprovalHistory()
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not approve.'))
    } finally {
      setDecisionBusy(false)
    }
  }

  async function handleReject() {
    if (!approvalRequestId || !decisionComment.trim()) return
    setDecisionBusy(true)
    try {
      await approvalService.rejectStep({ approvalRequestId, comments: decisionComment.trim() })
      toast.success(tx('Rejected.'))
      setDecisionComment('')
      setRejecting(false)
      loadApprovalHistory()
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not reject.'))
    } finally {
      setDecisionBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => navigate(LIST_ROUTE)} aria-label={tx('Back to requisitions')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <div>
            <p className="font-mono text-xs text-muted-foreground">{requisition.requisitionNumber ?? tx('Draft')}</p>
            <h1 className="text-xl font-semibold text-foreground">
              {requisition.openings} × {requisition.position}
            </h1>
          </div>
        </div>
        <StatusPill
          tone={REQUISITION_STATUS_TONE[requisition.status]}
          icon={REQUISITION_STATUS_ICON[requisition.status]}
          label={REQUISITION_STATUS_LABELS[requisition.status]}
        />
      </div>

      {approvalRequest && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Approval')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {canDecide && (
              <div className="flex flex-col gap-2 rounded-md border border-border p-3">
                <p className="text-sm text-foreground">{tx('This requisition is waiting on your decision.')}</p>
                <Textarea
                  aria-label={tx('Decision comment')}
                  rows={2}
                  placeholder={rejecting ? tx('Reason for rejecting (required)') : tx('Comment (optional)')}
                  value={decisionComment}
                  onChange={(e) => setDecisionComment(e.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  {rejecting ? (
                    <>
                      <Button
                        variant="danger"
                        disabled={decisionBusy || !decisionComment.trim()}
                        onClick={() => void handleReject()}
                      >
                        <X className="mr-1 h-4 w-4" aria-hidden="true" />
                        {tx('Confirm reject')}
                      </Button>
                      <Button variant="ghost" disabled={decisionBusy} onClick={() => setRejecting(false)}>
                        {tx('Back')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button disabled={decisionBusy} onClick={() => void handleApprove()}>
                        <Check className="mr-1 h-4 w-4" aria-hidden="true" />
                        {tx('Approve')}
                      </Button>
                      <Button variant="secondary" disabled={decisionBusy} onClick={() => setRejecting(true)}>
                        <X className="mr-1 h-4 w-4" aria-hidden="true" />
                        {tx('Reject')}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )}
            {approvalHistory.length > 0 && (
              <Timeline>
                {approvalHistory.map((entry) => (
                  <TimelineItem
                    key={entry.id}
                    variant={HISTORY_VARIANT[entry.action] ?? 'default'}
                    title={
                      <>
                        <span className="font-medium">{names[entry.approverUid] ?? tx('Approver')}</span> — {APPROVAL_ACTION_LABELS[entry.action] ?? entry.action}
                        {entry.comments ? `: "${entry.comments}"` : ''}
                      </>
                    }
                    timestamp={formatDateTime(entry.timestamp)}
                  />
                ))}
              </Timeline>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
          <Field label={tx('Outlet')} value={OUTLET_NAMES[requisition.outletId] ?? requisition.outletId} />
          <Field label={tx('Department')} value={DEPARTMENT_NAMES[requisition.departmentId] ?? requisition.departmentId} />
          <Field label={tx('Employment type')} value={EMPLOYMENT_TYPE_LABELS[requisition.employmentType] ?? requisition.employmentType} />
          {requisition.contractType && (
            <Field label={tx('Contract type')} value={CONTRACT_TYPE_LABELS[requisition.contractType]} />
          )}
          <Field label={tx('Requisition type')} value={REQUISITION_TYPE_LABELS[requisition.requisitionType] ?? requisition.requisitionType} />
          <Field label={tx('Target join date')} value={requisition.targetJoinDate} />
          <Field label={tx('Budgeted')} value={requisition.budgeted ? tx('Yes') : tx('No')} />
          <Field label={tx('Filled')} value={tx('{filledCount} of {openings}', { filledCount: requisition.filledCount, openings: requisition.openings })} />
          <Field label={tx('Vacancy stage')} value={requisition.vacancyStage ? codeLabel(requisition.vacancyStage) : tx('Not open yet')} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Justification')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 p-4 pt-0 text-sm text-foreground">
          <p className="whitespace-pre-wrap">{requisition.justification}</p>
          <Field label={tx('Key responsibilities')} value={requisition.responsibilities} />
          <Field label={tx('Requirements')} value={requisition.requirements} />
          <Field label={tx('Work schedule')} value={requisition.workSchedule} />
        </CardContent>
      </Card>

      {/* Compensation — §3-C salary range/allowances, hrManager/GM/Director/superAdmin only */}
      <PermissionGuard permission={PERMISSIONS.RECRUITMENT_VIEW_COMPENSATION}>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>{tx('Compensation')}</CardTitle>
            {!showCompensationForm && (
              <Button variant="secondary" size="sm" onClick={openCompensationForm}>
                {compensation ? tx('Edit') : tx('Set compensation')}
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {showCompensationForm ? (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="salaryMin">{tx('Salary min (IDR) *')}</Label>
                    <Input
                      id="salaryMin"
                      type="number"
                      min={0}
                      value={compensationForm.salaryMin}
                      onChange={(e) => setCompensationForm((prev) => ({ ...prev, salaryMin: e.target.value }))}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="salaryMax">{tx('Salary max (IDR) *')}</Label>
                    <Input
                      id="salaryMax"
                      type="number"
                      min={0}
                      value={compensationForm.salaryMax}
                      onChange={(e) => setCompensationForm((prev) => ({ ...prev, salaryMax: e.target.value }))}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="positionAllowance">{tx('Position allowance')}</Label>
                    <Input
                      id="positionAllowance"
                      type="number"
                      min={0}
                      value={compensationForm.positionAllowance}
                      onChange={(e) => setCompensationForm((prev) => ({ ...prev, positionAllowance: e.target.value }))}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="phoneAllowance">{tx('Phone allowance')}</Label>
                    <Input
                      id="phoneAllowance"
                      type="number"
                      min={0}
                      value={compensationForm.phoneAllowance}
                      onChange={(e) => setCompensationForm((prev) => ({ ...prev, phoneAllowance: e.target.value }))}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="transportationAllowance">{tx('Transportation allowance')}</Label>
                    <Input
                      id="transportationAllowance"
                      type="number"
                      min={0}
                      value={compensationForm.transportationAllowance}
                      onChange={(e) =>
                        setCompensationForm((prev) => ({ ...prev, transportationAllowance: e.target.value }))
                      }
                    />
                  </div>
                </div>
                {compensationError && <ErrorMessage message={compensationError} />}
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setShowCompensationForm(false)}>
                    {tx('Cancel')}
                  </Button>
                  <Button
                    onClick={() => void handleSaveCompensation()}
                    disabled={!compensationForm.salaryMin || !compensationForm.salaryMax}
                    loading={savingCompensation}
                  >
                    {tx('Save')}
                  </Button>
                </div>
              </div>
            ) : loadingCompensation ? (
              <FieldsSkeleton />
            ) : compensationError ? (
              <ErrorMessage message={compensationError} />
            ) : compensation ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Field label={tx('Salary range')} value={`${compensation.salaryMin.toLocaleString('id-ID')} – ${compensation.salaryMax.toLocaleString('id-ID')}`} />
                <Field label={tx('Position allowance')} value={compensation.positionAllowance?.toLocaleString('id-ID') ?? '—'} />
                <Field label={tx('Phone allowance')} value={compensation.phoneAllowance?.toLocaleString('id-ID') ?? '—'} />
                <Field
                  label={tx('Transportation allowance')}
                  value={compensation.transportationAllowance?.toLocaleString('id-ID') ?? '—'}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{tx('No compensation data on file.')}</p>
            )}
          </CardContent>
        </Card>
      </PermissionGuard>

      {/* Attachments — §3-D org chart excerpt, workload evidence, event brief */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('Attachments')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {canAct && <FileUpload module="hr" resourceType="requisitionAttachment" resourceId={id} />}
          <FileList files={attachments} />
        </CardContent>
      </Card>

      {canAct && requisition.status !== 'completed' && requisition.status !== 'cancelled' && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap gap-2">
              {requisition.status === 'draft' && (
                <>
                  <Button onClick={handleSubmit} loading={busy}>
                    {tx('Submit for approval')}
                  </Button>
                  <Button variant="secondary" onClick={() => navigate(`/recruitment/requisitions/${id}/edit`)} disabled={busy}>
                    {tx('Edit draft')}
                  </Button>
                </>
              )}
              {canAddCandidates && (
                <Button onClick={() => navigate(`/recruitment/candidates/new?requisitionId=${id}`)} disabled={busy}>
                  <UserPlus className="mr-1 h-4 w-4" aria-hidden="true" />
                  {tx('Add candidate')}
                </Button>
              )}
            </div>

            {confirmingCancel ? (
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  aria-label={tx('Cancellation reason')}
                  className="w-56"
                  placeholder={tx('Reason')}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
                <Button variant="danger" onClick={() => handleCancel(true)} loading={busy}>
                  {tx('Confirm cancel')}
                </Button>
                <Button variant="ghost" onClick={() => setConfirmingCancel(false)} disabled={busy}>
                  {tx('Keep')}
                </Button>
              </div>
            ) : (
              <Button variant="ghost" onClick={() => setConfirmingCancel(true)} disabled={busy}>
                {tx('Cancel requisition')}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {tx('Candidates ({candidatesCount})', { candidatesCount: candidates.length })}
        </h2>
        {candidates.length === 0 ? (
          <EmptyState
            title={tx('No candidates yet')}
            description={
              requisition.status === 'approved'
                ? tx('Add the first applicant against this vacancy.')
                : tx('Candidates can only be added once the requisition is approved.')
            }
          />
        ) : (
          candidates.map((candidate) => (
            <Card key={candidate.id} className="cursor-pointer" onClick={() => navigate(`/recruitment/candidates/${candidate.id}`)}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-muted-foreground">{candidate.candidateNumber}</p>
                  <p className="font-medium text-foreground">{candidate.fullName}</p>
                </div>
                <StatusPill
                  tone={CANDIDATE_STAGE_TONE[candidate.currentStage]}
                  icon={CANDIDATE_STAGE_ICON[candidate.currentStage]}
                  label={CANDIDATE_STAGE_LABELS[candidate.currentStage]}
                />
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
