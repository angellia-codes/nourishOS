import { txMap } from '@/lib/i18n'
import type { AppraisalReviewType, AppraisalTemplate } from '@/types'

type TemplateStatus = AppraisalTemplate['templateStatus']

export const TEMPLATE_STATUS_LABELS: Record<TemplateStatus, string> = txMap({
  draft: 'Draft',
  pendingGm: 'Awaiting GM',
  approved: 'Approved',
  stale: 'Stale',
  archived: 'Archived',
})

export const TEMPLATE_STATUS_VARIANT: Record<TemplateStatus, 'success' | 'warning' | 'neutral'> = {
  draft: 'warning',
  pendingGm: 'warning',
  approved: 'success',
  stale: 'warning',
  archived: 'neutral',
}

export const REVIEW_TYPE_LABELS: Record<AppraisalReviewType, string> = txMap({
  probation: 'Probation',
  quarterly: 'Quarterly',
  annual: 'Annual',
})
