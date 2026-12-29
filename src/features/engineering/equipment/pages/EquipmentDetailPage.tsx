import { APPROVAL_ACTION_LABELS } from '@/constants/statuses'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRightLeft, Check, Pencil, Wrench, X } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, Label, Select, StatusPill, Textarea } from '@/components/ui'
import { DetailSkeleton, EmptyState, LoadError, PermissionGuard, RecordPhotoEditor, RecordPhotos } from '@/components/shared'
import { COLLECTIONS, DEPARTMENTS, OUTLETS, OUTLET_AREAS, PERMISSIONS } from '@/constants'
import { toLoadFailure, useAuth, useFirestoreDoc, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { approvalService, userService } from '@/services/shared'
import { formatDate, formatDateTime } from '@/utils'
import * as equipmentService from '../equipmentService'
import {
  EQUIPMENT_CRITICALITY_ICON,
  EQUIPMENT_CRITICALITY_TONE,
  EQUIPMENT_STATUS_ICON,
  EQUIPMENT_STATUS_TONE,
  formatCategorySpec,
  formatCriticalityLabel,
  formatStatusLabel,
} from '../equipmentFormat'
import type { ApprovalHistoryEntry, ApprovalRequest, Equipment } from '@/types'

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm text-foreground">{value}</p>
    </div>
  )
}

/**
 * equipment-master-design.md §8 — read-only summary, edit, status control,
 * outlet transfer, decommission request, and an empty maintenance-history
 * placeholder until Module B exists. Approve/reject the pending decommission
 * request lives here too (§5.2's outlet-scoped approver) — the dashboard's
 * Pending Approvals widget only links back to this page, it doesn't own the
 * decision itself.
 */
export function EquipmentDetailPage() {
  useLang()
  const { equipmentId } = useParams<{ equipmentId: string }>()
  const navigate = useNavigate()
  const toast = useToast()
  const { profile } = useAuth()

  const { data: equipment, loading, error, retry } = useFirestoreDoc<Equipment>(COLLECTIONS.EQUIPMENT, equipmentId)

  const [history, setHistory] = useState<ApprovalHistoryEntry[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [statusBusy, setStatusBusy] = useState(false)
  const [approvalRequest, setApprovalRequest] = useState<ApprovalRequest | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [decisionComment, setDecisionComment] = useState('')
  const [decisionBusy, setDecisionBusy] = useState(false)

  const [transferOutletId, setTransferOutletId] = useState('')
  const [transferArea, setTransferArea] = useState('')
  const [transferring, setTransferring] = useState(false)

  const [decommissionReason, setDecommissionReason] = useState('')
  const [requestingDecommission, setRequestingDecommission] = useState(false)

  const approvalRequestId = equipment?.decommissionApprovalRequestId ?? null

  function loadHistory() {
    if (!approvalRequestId) return
    void approvalService.getApprovalHistory(approvalRequestId).then(setHistory).catch(() => undefined)
  }

  useEffect(() => {
    if (!approvalRequestId) {
      setHistory([])
      return
    }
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
  }, [approvalRequestId, equipment?.status])

  useEffect(() => {
    if (!approvalRequestId) {
      setApprovalRequest(null)
      return
    }
    return approvalService.subscribeToApprovalRequest(approvalRequestId, setApprovalRequest)
  }, [approvalRequestId])

  useEffect(() => {
    return userService.subscribeToDirectory((users) =>
      setNames(Object.fromEntries(users.map((entry) => [entry.uid, entry.displayName]))),
    )
  }, [])

  async function handleStatusChange(status: 'active' | 'underRepair') {
    if (!equipmentId) return
    setStatusBusy(true)
    try {
      await equipmentService.updateEquipmentStatus(equipmentId, status)
      toast.success(tx('Status set to {status}.', { status: formatStatusLabel(status) }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not change status.'))
    } finally {
      setStatusBusy(false)
    }
  }

  async function handleTransfer() {
    if (!equipmentId || !transferOutletId || !transferArea) return
    setTransferring(true)
    try {
      await equipmentService.transferEquipmentOutlet({ equipmentId, outletId: transferOutletId, area: transferArea })
      toast.success(tx('Transferred. The asset code stays the same.'))
      setTransferOutletId('')
      setTransferArea('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not transfer this asset.'))
    } finally {
      setTransferring(false)
    }
  }

  async function handleRequestDecommission() {
    if (!equipmentId || !decommissionReason.trim()) return
    setRequestingDecommission(true)
    try {
      await equipmentService.requestEquipmentDecommission(equipmentId, decommissionReason.trim())
      toast.success(tx('Sent to the outlet manager for approval.'))
      setDecommissionReason('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not submit the decommission request.'))
    } finally {
      setRequestingDecommission(false)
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

  if (error) return <LoadError failure={toLoadFailure(error)} onRetry={retry} className="max-w-2xl" />
  if (loading) return <DetailSkeleton className="max-w-2xl" cards={3} />

  if (!equipment) {
    return <EmptyState title={tx('Equipment not found')} description={tx('This asset may have been removed.')} />
  }

  const outletName = OUTLETS.find((o) => o.id === equipment.outletId)?.name ?? equipment.outletId
  const savedPhotos = <RecordPhotos resourceType="equipment" resourceId={equipment.id} label={equipment.assetCode} />
  const isDecommissioned = equipment.status === 'decommissioned'
  const hasPendingDecommission = Boolean(equipment.decommissionApprovalRequestId) && !isDecommissioned

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate('/engineering/assets')} aria-label={tx('Back')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <div className="flex-1">
          <h1 className="font-mono text-xl font-semibold text-foreground">{equipment.assetCode}</h1>
          <p className="text-sm text-muted-foreground">{equipment.name}</p>
        </div>
        {!isDecommissioned && (
          <PermissionGuard permission={PERMISSIONS.EQUIPMENT_MANAGE}>
            <Button variant="secondary" onClick={() => navigate(`/engineering/assets/${equipmentId}/edit`)}>
              <Pencil className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tx('Edit')}
            </Button>
          </PermissionGuard>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <StatusPill tone={EQUIPMENT_STATUS_TONE[equipment.status]} icon={EQUIPMENT_STATUS_ICON[equipment.status]} label={formatStatusLabel(equipment.status)} />
        <StatusPill
          tone={EQUIPMENT_CRITICALITY_TONE[equipment.criticality]}
          icon={EQUIPMENT_CRITICALITY_ICON[equipment.criticality]}
          label={formatCriticalityLabel(equipment)}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Details')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4">
          <Field label={tx('Category')} value={formatCategorySpec(equipment)} />
          <Field label={tx('Outlet')} value={outletName} />
          <Field label={tx('Area')} value={equipment.area} />
          <Field label={tx('Location detail')} value={equipment.locationDetail ?? '—'} />
          <Field label={tx('Department')} value={DEPARTMENTS.find((d) => d.id === equipment.departmentId)?.name ?? '—'} />
          <Field label={tx('Manufacturer / Model')} value={[equipment.manufacturer, equipment.model].filter(Boolean).join(' / ') || '—'} />
          <Field label={tx('Serial number')} value={equipment.serialNumber ?? '—'} />
          <Field label={tx('Installed')} value={equipment.installDate ? formatDate(equipment.installDate) : '—'} />
          <Field label={tx('Warranty expiry')} value={equipment.warrantyExpiryDate ? formatDate(equipment.warrantyExpiryDate) : '—'} />
          <Field label={tx('Service vendor')} value={equipment.serviceVendorName ?? '—'} />
          {equipment.notes && (
            <div className="col-span-2">
              <Field label={tx('Notes')} value={equipment.notes} />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Photos')}</CardTitle>
        </CardHeader>
        <CardContent>
          {isDecommissioned ? (
            savedPhotos
          ) : (
            <PermissionGuard permission={PERMISSIONS.EQUIPMENT_MANAGE} fallback={savedPhotos}>
              <RecordPhotoEditor
                module="operations"
                resourceType="equipment"
                resourceId={equipment.id}
                label={equipment.assetCode}
                stampLines={[outletName, equipment.assetCode]}
              />
            </PermissionGuard>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Maintenance history')}</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            title={tx('Not tracked yet')}
            description={tx('Preventive Maintenance (Module B) will schedule and log service against this asset once it ships.')}
          />
        </CardContent>
      </Card>

      {isDecommissioned ? (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Decommissioned')}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            <Field label={tx('Decommissioned')} value={equipment.decommissionedAt ? formatDateTime(equipment.decommissionedAt) : '—'} />
            <Field label={tx('Approved by')} value={equipment.decommissionedBy ? names[equipment.decommissionedBy] ?? equipment.decommissionedBy : '—'} />
            <div className="col-span-2">
              <Field label={tx('Reason')} value={equipment.decommissionReason ?? '—'} />
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <PermissionGuard permission={PERMISSIONS.EQUIPMENT_MANAGE}>
            <Card>
              <CardHeader>
                <CardTitle>{tx('Status')}</CardTitle>
              </CardHeader>
              <CardContent className="flex gap-2">
                <Button
                  variant={equipment.status === 'active' ? 'secondary' : 'primary'}
                  disabled={statusBusy || equipment.status === 'underRepair'}
                  onClick={() => void handleStatusChange('underRepair')}
                >
                  <Wrench className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  {tx('Mark under repair')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={statusBusy || equipment.status === 'active'}
                  onClick={() => void handleStatusChange('active')}
                >
                  {tx('Mark active')}
                </Button>
              </CardContent>
            </Card>
          </PermissionGuard>

          <PermissionGuard permission={PERMISSIONS.EQUIPMENT_MANAGE}>
            <Card>
              <CardHeader>
                <CardTitle>{tx('Transfer outlet')}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="text-sm text-muted-foreground">
                  {tx('The asset code stays the same after a transfer — codes are immutable once issued (§3.5).')}
                </p>
                <div className="flex gap-3">
                  <div className="flex flex-1 flex-col gap-1.5">
                    <Label htmlFor="transfer-outlet">{tx('Destination outlet')}</Label>
                    <Select
                      id="transfer-outlet"
                      value={transferOutletId}
                      onChange={(event) => {
                        setTransferOutletId(event.target.value)
                        setTransferArea('')
                      }}
                    >
                      <option value="">{tx('Select…')}</option>
                      {OUTLETS.filter((o) => o.id !== equipment.outletId).map((outlet) => (
                        <option key={outlet.id} value={outlet.id}>
                          {outlet.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="flex flex-1 flex-col gap-1.5">
                    <Label htmlFor="transfer-area">{tx('Destination area')}</Label>
                    <Select
                      id="transfer-area"
                      value={transferArea}
                      disabled={!transferOutletId}
                      onChange={(event) => setTransferArea(event.target.value)}
                    >
                      <option value="">{tx('Select…')}</option>
                      {(OUTLET_AREAS[transferOutletId] ?? []).map((area) => (
                        <option key={area} value={area}>
                          {area}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  disabled={!transferOutletId || !transferArea || transferring}
                  onClick={() => void handleTransfer()}
                >
                  <ArrowRightLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  {transferring ? tx('Transferring…') : tx('Transfer')}
                </Button>
              </CardContent>
            </Card>
          </PermissionGuard>

          <PermissionGuard permission={PERMISSIONS.EQUIPMENT_DECOMMISSION}>
            <Card>
              <CardHeader>
                <CardTitle>{tx('Decommission')}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {hasPendingDecommission ? (
                  <p className="text-sm text-muted-foreground">
                    {tx("A decommission request is pending with this asset's outlet manager.")}
                  </p>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground">
                      {tx("Ends this asset's PM obligation and removes it from scheduling once the outlet manager approves.")}
                    </p>
                    <Textarea
                      aria-label={tx('Reason for decommissioning')}
                      value={decommissionReason}
                      placeholder={tx('Beyond economical repair after compressor failure')}
                      onChange={(event) => setDecommissionReason(event.target.value)}
                    />
                    <Button
                      variant="secondary"
                      disabled={!decommissionReason.trim() || requestingDecommission}
                      onClick={() => void handleRequestDecommission()}
                    >
                      {requestingDecommission ? tx('Submitting…') : tx('Request decommission')}
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>
          </PermissionGuard>
        </>
      )}

      {(canDecide || history.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Approval')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {canDecide && (
              <div className="flex flex-col gap-2 rounded-md border border-border p-3">
                <p className="text-sm text-foreground">{tx('This decommission request is waiting on your decision.')}</p>
                <Textarea
                  aria-label={tx('Decision comment')}
                  rows={2}
                  placeholder={rejecting ? tx('Reason for rejecting (required)') : tx('Comment (optional)')}
                  value={decisionComment}
                  onChange={(event) => setDecisionComment(event.target.value)}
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
              <div className="flex flex-col gap-2">
                {history.map((entry) => (
                  <p key={entry.id} className="text-sm text-foreground">
                    <span className="font-medium">{names[entry.approverUid] ?? tx('Approver')}</span> — {APPROVAL_ACTION_LABELS[entry.action] ?? entry.action}
                    {entry.comments ? `: ${entry.comments}` : ''}
                    <span className="ml-2 text-xs text-muted-foreground">{formatDateTime(entry.timestamp)}</span>
                  </p>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
