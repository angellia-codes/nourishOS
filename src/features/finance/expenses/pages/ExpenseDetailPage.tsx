import { APPROVAL_ACTION_LABELS } from '@/constants/statuses'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Archive, Banknote, Check, Lock, Pencil, Send, X } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  StatusPill,
  Textarea,
  Timeline,
  TimelineItem,
} from '@/components/ui'
import { DetailSkeleton, EmptyState, FileList, FileUpload, LoadError, PermissionGuard } from '@/components/shared'
import { COLLECTIONS, PERMISSIONS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import { where, orderBy } from '@/services/firestore'
import { toLoadFailure, useAuth, useFirestoreDoc, useFirestoreQuery, useToast } from '@/hooks'
import { approvalService, userService } from '@/services/shared'
import { formatDate, formatDateTime } from '@/utils'
import * as expenseService from '../expenseService'
import {
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_STATUS_ICON,
  EXPENSE_STATUS_LABELS,
  EXPENSE_STATUS_TONE,
  PAYMENT_CATEGORY_LABELS,
  formatIdr,
  isEditable,
} from '../expenseFormat'
import type { ApprovalHistoryEntry, ApprovalRequest, ExpenseRequest, FileMetadata } from '@/types'

const HISTORY_VARIANT: Record<string, 'default' | 'success' | 'warning' | 'error'> = {
  approve: 'success',
  approve_override: 'success',
  reject: 'error',
  returnForRevision: 'warning',
}

/**
 * The whole expense lifecycle on one page — expense-request.md §4/§7.
 *
 * Receipts live here rather than on the form because createFileMetadata needs an
 * existing resourceId, and §4 Section C makes at least one of them a submission
 * requirement: the Submit button says which requirement is missing instead of
 * going dead.
 *
 * Approve/reject live here rather than on a dedicated approval-queue page —
 * the dashboard's Pending Approvals widget only links back to this page, it
 * doesn't own the decision itself (approval_engine.md §19).
 */
export function ExpenseDetailPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { expenseRequestId } = useParams<{ expenseRequestId: string }>()
  const { user, profile } = useAuth()

  const { data: expense, loading, error, retry } = useFirestoreDoc<ExpenseRequest>(
    COLLECTIONS.EXPENSE_REQUESTS,
    expenseRequestId,
  )
  const { data: receipts } = useFirestoreQuery<FileMetadata>(
    COLLECTIONS.FILES,
    expenseRequestId
      ? [
          where('resourceType', '==', 'expenseRequest'),
          where('resourceId', '==', expenseRequestId),
          where('fileStatus', '==', 'available'),
          orderBy('createdAt', 'desc'),
        ]
      : [],
    [expenseRequestId],
  )

  const [history, setHistory] = useState<ApprovalHistoryEntry[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [paymentReference, setPaymentReference] = useState('')
  const [busy, setBusy] = useState(false)

  const [approvalRequest, setApprovalRequest] = useState<ApprovalRequest | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [decisionComment, setDecisionComment] = useState('')
  const [decisionBusy, setDecisionBusy] = useState(false)

  const approvalRequestId = expense?.approvalRequestId ?? null

  function loadHistory() {
    if (!approvalRequestId) return
    void approvalService.getApprovalHistory(approvalRequestId).then(setHistory).catch(() => undefined)
  }

  useEffect(() => {
    if (!approvalRequestId) return
    let cancelled = false
    void approvalService
      .getApprovalHistory(approvalRequestId)
      .then((entries) => {
        if (!cancelled) setHistory(entries)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [approvalRequestId, expense?.status])

  useEffect(() => {
    if (!approvalRequestId) {
      setApprovalRequest(null)
      return
    }
    return approvalService.subscribeToApprovalRequest(approvalRequestId, setApprovalRequest)
  }, [approvalRequestId])

  useEffect(() => {
    return userService.subscribeToDirectory(
      (users) => setNames(Object.fromEntries(users.map((entry) => [entry.uid, entry.displayName]))),
      () => setNames({}),
    )
  }, [])

  if (error) {
    return (
      <LoadError
        failure={toLoadFailure(error)}
        onRetry={retry}
        deniedText={tx("You can only open your own requests, your department's, or — for Finance — any of them.")}
        className="max-w-2xl"
      />
    )
  }
  if (loading) return <DetailSkeleton className="max-w-2xl" cards={3} />

  if (!expense || !expenseRequestId) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Lock className="h-8 w-8" aria-hidden="true" />}
          title={tx('Expense request unavailable')}
          description={tx("You can only open your own requests, your department's, or — for Finance — any of them.")}
        />
      </div>
    )
  }

  const isOwner = expense.requestedBy === user?.uid
  const editable = isOwner && isEditable(expense.status)
  const missingReceipt = receipts.length === 0
  const missingItems = expense.items.length === 0
  const canSubmit = editable && !missingReceipt && !missingItems
  const isCashAdvance = expense.paymentCategory === 'cashAdvance'
  const receiptCardTitle = isCashAdvance ? tx('Quotation / Item Photo') : tx('Invoice')
  const receiptHint = isCashAdvance
    ? tx('Attach a quotation or a photo of the item before submitting.')
    : tx('Attach an invoice before submitting.')

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true)
    try {
      await action()
      toast.success(success)
    } catch (actionError) {
      toast.error(actionError instanceof Error ? actionError.message : tx('That did not work.'))
    } finally {
      setBusy(false)
    }
  }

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
      loadHistory()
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
      loadHistory()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not reject.'))
    } finally {
      setDecisionBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <Button variant="ghost" className="self-start" onClick={() => navigate('/finance')}>
        <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
        {tx('Expense Requests')}
      </Button>

      <Card>
        <CardHeader className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill
              tone={EXPENSE_STATUS_TONE[expense.status]}
              icon={EXPENSE_STATUS_ICON[expense.status]}
              label={EXPENSE_STATUS_LABELS[expense.status]}
            />
            <Badge variant="neutral">{EXPENSE_CATEGORY_LABELS[expense.category]}</Badge>
            <Badge variant="neutral">{PAYMENT_CATEGORY_LABELS[expense.paymentCategory]}</Badge>
          </div>
          <CardTitle>{expense.requestNumber ?? tx('Unsubmitted draft')}</CardTitle>
          <p className="text-xs text-muted-foreground">
            {tx('{requestedBy} · spent {expenseDate}{value}', { requestedBy: names[expense.requestedBy] ?? tx('Requester'), expenseDate: formatDate(expense.expenseDate), value: expense.paidAt && ` ${tx('· paid {paidAt}', { paidAt: formatDateTime(expense.paidAt) })}` })}
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="whitespace-pre-wrap text-sm text-foreground">{expense.purpose}</p>

          <div className="flex flex-col gap-1.5">
            {expense.items.map((item, index) => (
              <div key={index} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-foreground">{item.description}</span>
                <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                  {formatIdr(item.amount)}
                </span>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-3 border-t border-border pt-2">
              <span className="text-sm font-medium text-foreground">{tx('Total')}</span>
              <span className="font-mono text-lg font-semibold tabular-nums text-foreground">
                {formatIdr(expense.totalAmount)}
              </span>
            </div>
          </div>

          {expense.notes && (
            <div className="rounded-md border border-border p-3">
              <p className="text-xs font-medium text-muted-foreground">{tx('Notes')}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{expense.notes}</p>
            </div>
          )}

          {expense.paymentReference && (
            <p className="text-xs text-muted-foreground">{tx('Payment reference: {paymentReference}', { paymentReference: expense.paymentReference })}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{receiptCardTitle}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {receipts.length === 0 && !editable ? (
            <p className="text-sm text-muted-foreground">{tx('Nothing attached.')}</p>
          ) : (
            <FileList files={receipts} />
          )}
          {editable && (
            <FileUpload module="finance" resourceType="expenseRequest" resourceId={expenseRequestId} />
          )}
        </CardContent>
      </Card>

      {editable && (
        <div className="flex flex-col items-end gap-2">
          {(missingReceipt || missingItems) && (
            <p className="text-xs text-muted-foreground">
              {missingItems ? tx('Add at least one item before submitting.') : receiptHint}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => navigate(`/finance/expenses/${expenseRequestId}/edit`)}
            >
              <Pencil className="mr-1 h-4 w-4" aria-hidden="true" />
              {tx('Edit')}
            </Button>
            <Button
              disabled={busy || !canSubmit}
              onClick={() =>
                void run(() => expenseService.submitExpenseRequest(expenseRequestId), tx('Submitted for approval.'))
              }
            >
              <Send className="mr-1 h-4 w-4" aria-hidden="true" />
              {tx('Submit for approval')}
            </Button>
          </div>
        </div>
      )}

      {expense.status === 'approved' && (
        <PermissionGuard permission={PERMISSIONS.EXPENSE_REQUESTS_PAY}>
          <Card>
            <CardHeader>
              <CardTitle>{tx('Payment')}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-end gap-2">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <label htmlFor="paymentReference" className="text-sm text-muted-foreground">
                  {tx('Payment reference (optional)')}
                </label>
                <Input
                  id="paymentReference"
                  value={paymentReference}
                  maxLength={120}
                  placeholder={tx('Transfer reference, voucher number…')}
                  onChange={(e) => setPaymentReference(e.target.value)}
                />
              </div>
              <Button
                disabled={busy}
                onClick={() =>
                  void run(
                    () =>
                      expenseService.markExpensePaid({
                        expenseRequestId,
                        paymentReference: paymentReference.trim() || undefined,
                      }),
                    tx('Marked as paid.'),
                  )
                }
              >
                <Banknote className="mr-1 h-4 w-4" aria-hidden="true" />
                {tx('Mark paid')}
              </Button>
            </CardContent>
          </Card>
        </PermissionGuard>
      )}

      {expense.status === 'paid' && (
        <PermissionGuard permission={PERMISSIONS.EXPENSE_REQUESTS_PAY}>
          <div className="flex justify-end">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await expenseService.closeExpenseRequest(expenseRequestId)
                  navigate('/finance')
                }, tx('Expense request closed.'))
              }
            >
              <Archive className="mr-1 h-4 w-4" aria-hidden="true" />
              {tx('Close')}
            </Button>
          </div>
        </PermissionGuard>
      )}

      {(canDecide || history.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Approval')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {canDecide && (
              <div className="flex flex-col gap-2 rounded-md border border-border p-3">
                <p className="text-sm text-foreground">{tx('This request is waiting on your decision.')}</p>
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
            {history.length > 0 && (
              <Timeline>
                {history.map((entry) => (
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
    </div>
  )
}
