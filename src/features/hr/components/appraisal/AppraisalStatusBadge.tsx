import { Pencil, Send, Clock, Undo2, Check, X, TimerOff, Ban, CheckCheck, type LucideIcon } from 'lucide-react'
import { StatusPill, type StatusTone } from '@/components/ui'
import type { ApprovalStatus } from '@/constants/statuses'
import { tx } from '@/lib/i18n'

// STYLE_GUIDE.md § Shared components — StatusPill is the generic renderer;
// this owns the appraisal-specific label/tone/icon mapping.
const CONFIG: Record<ApprovalStatus, { label: string; tone: StatusTone; icon: LucideIcon; pulseDot?: boolean }> = {
  draft: { get label() { return tx('Draft') }, tone: 'draft', icon: Pencil },
  submitted: { get label() { return tx('Submitted') }, tone: 'info', icon: Send },
  pending: { get label() { return tx('Pending GM Approval') }, tone: 'warning', icon: Clock, pulseDot: true },
  returnedForRevision: { get label() { return tx('Returned for Revision') }, tone: 'warning', icon: Undo2 },
  approved: { get label() { return tx('Approved') }, tone: 'success', icon: Check },
  rejected: { get label() { return tx('Rejected') }, tone: 'error', icon: X },
  expired: { get label() { return tx('Expired') }, tone: 'error', icon: TimerOff },
  cancelled: { get label() { return tx('Cancelled') }, tone: 'neutral', icon: Ban },
  completed: { get label() { return tx('Completed') }, tone: 'closed', icon: CheckCheck },
}

export function AppraisalStatusBadge({ status }: { status: ApprovalStatus }) {
  const { label, tone, icon, pulseDot } = CONFIG[status]
  return <StatusPill tone={tone} icon={icon} label={label} pulseDot={pulseDot} />
}
