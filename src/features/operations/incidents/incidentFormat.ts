import { Inbox, Eye, Search, Check, CheckCheck, RotateCcw, type LucideIcon } from 'lucide-react'
import type { StatusTone } from '@/components/ui'
import type { Priority } from '@/constants/statuses'
import { txMap, dateLocale } from '@/lib/i18n'
import type { IncidentStatus, IncidentType } from '@/types'

/** incident-report.md §3 — type-based routing (who owns the investigation). */
export const INCIDENT_ROUTING: Record<IncidentType, string> = txMap({
  customerComplaint: 'Outlet/Department Leader',
  foodSafety: 'Department Leader + HR (cc)',
  workplaceInjury: 'HR Manager',
  equipmentFailure: 'Engineering',
  theft: 'Security',
  securityIncident: 'Security',
  utilityFailure: 'Engineering',
  nearMiss: 'Department Leader',
})

/** "15 Jul 2026, 18:45" from a stored ISO datetime. */
export function formatIncidentDateTime(isoDateTime: string): string {
  const date = new Date(isoDateTime)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(dateLocale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export const INCIDENT_TYPE_LABELS: Record<IncidentType, string> = txMap({
  customerComplaint: 'Customer Complaint',
  foodSafety: 'Food Safety',
  workplaceInjury: 'Workplace Injury',
  equipmentFailure: 'Equipment Failure',
  theft: 'Theft',
  securityIncident: 'Security Incident',
  utilityFailure: 'Utility Failure',
  nearMiss: 'Near Miss',
})

/** incident-report.md §5 status lifecycle. */
export const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = txMap({
  reported: 'Reported',
  underReview: 'Under Review',
  investigating: 'Investigating',
  resolved: 'Resolved',
  closed: 'Closed',
  reopened: 'Reopened',
})

/** STYLE_GUIDE.md § Shared components — StatusPill tone/icon mapping for the status Badge. */
export const INCIDENT_STATUS_TONE: Record<IncidentStatus, StatusTone> = {
  reported: 'info',
  underReview: 'warning',
  investigating: 'warning',
  resolved: 'success',
  closed: 'closed',
  reopened: 'error',
}

export const INCIDENT_STATUS_ICON: Record<IncidentStatus, LucideIcon> = {
  reported: Inbox,
  underReview: Eye,
  investigating: Search,
  resolved: Check,
  closed: CheckCheck,
  reopened: RotateCcw,
}

export const INCIDENT_SEVERITY_LABELS: Record<Priority, string> = txMap({
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
})

export const INCIDENT_SEVERITY_VARIANT: Record<Priority, 'neutral' | 'success' | 'warning' | 'error' | 'info'> = {
  critical: 'error',
  high: 'error',
  medium: 'warning',
  low: 'neutral',
}

/** Forward transition per incident-report.md §8 updateIncidentStatus. */
export const INCIDENT_NEXT_STATUS: Partial<Record<IncidentStatus, IncidentStatus>> = {
  reported: 'underReview',
  underReview: 'investigating',
  investigating: 'resolved',
  resolved: 'closed',
  reopened: 'investigating',
}
