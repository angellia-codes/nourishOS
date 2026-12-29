import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Badge, Button, Card, CardContent, Select, StatusPill } from '@/components/ui'
import { useLoadState } from '@/hooks'
import { EmptyState, ListSkeleton, LoadedCount, LoadError, PermissionGuard } from '@/components/shared'
import { PERMISSIONS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import * as incidentService from '../incidentService'
import {
  INCIDENT_SEVERITY_LABELS,
  INCIDENT_SEVERITY_VARIANT,
  INCIDENT_STATUS_ICON,
  INCIDENT_STATUS_LABELS,
  INCIDENT_STATUS_TONE,
  INCIDENT_TYPE_LABELS,
  formatIncidentDateTime,
} from '../incidentFormat'
import type { IncidentReport, IncidentStatus } from '@/types'

const OPEN_STATUSES: IncidentStatus[] = ['reported', 'underReview', 'investigating', 'reopened']

/** Incident Report log — incident-report.md §1/§10. */
export function IncidentListPage() {
  useLang()
  const navigate = useNavigate()

  const [incidents, setIncidents] = useState<IncidentReport[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()
  const [statusFilter, setStatusFilter] = useState<'all' | IncidentStatus>('all')

  useEffect(() => {
    return incidentService.subscribeToIncidentReports(setIncidents, fail)
  }, [attempt, fail])

  const visible = (incidents ?? []).filter((incident) => statusFilter === 'all' || incident.status === statusFilter)
  const openCount = (incidents ?? []).filter((incident) => OPEN_STATUSES.includes(incident.status)).length
  const criticalOpenCount = (incidents ?? []).filter(
    (incident) => incident.severity === 'critical' && OPEN_STATUSES.includes(incident.status),
  ).length

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Incident Reports')}</h1>
          <p className="text-sm text-muted-foreground">
            <LoadedCount ready={incidents !== null} failure={failure}>
              {tx('{openCount} open · {criticalOpenCount} critical open', { openCount, criticalOpenCount })}
            </LoadedCount>
          </p>
        </div>
        <PermissionGuard permission={PERMISSIONS.INCIDENTS_CREATE}>
          <Button type="button" onClick={() => navigate('/operations/incidents/new')}>
            <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
            {tx('Report Incident')}
          </Button>
        </PermissionGuard>
      </div>

      <div className="max-w-xs">
        <Select aria-label={tx('Filter by status')} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | IncidentStatus)}>
          <option value="all">{tx('All statuses')}</option>
          {Object.entries(INCIDENT_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      {failure ? (
        <LoadError failure={failure} onRetry={retry} />
      ) : incidents === null ? (
        <ListSkeleton />
      ) : visible.length === 0 ? (
        <EmptyState
          title={incidents.length === 0 ? tx('No incidents reported yet') : tx('No incidents with this status')}
          description={
            incidents.length === 0
              ? tx('Report anything that hurt someone, damaged something or nearly did.')
              : tx('Show every status to see the rest.')
          }
          action={
            incidents.length === 0 ? (
              <PermissionGuard permission={PERMISSIONS.INCIDENTS_CREATE}>
                <Button variant="secondary" onClick={() => navigate('/operations/incidents/new')}>
                  {tx('Report an incident')}
                </Button>
              </PermissionGuard>
            ) : (
              <Button variant="secondary" onClick={() => setStatusFilter('all')}>
                {tx('Show all statuses')}
              </Button>
            )
          }
        />
      ) : (
        visible.map((incident) => (
          <Card
            key={incident.id}
            className="cursor-pointer transition-colors duration-150 hover:border-primary/40"
            onClick={() => navigate(`/operations/incidents/${incident.id}`)}
          >
            <CardContent className="flex flex-col gap-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-foreground">{incident.title}</p>
                <div className="flex items-center gap-2">
                  <Badge variant={INCIDENT_SEVERITY_VARIANT[incident.severity]}>{INCIDENT_SEVERITY_LABELS[incident.severity]}</Badge>
                  <StatusPill
                    tone={INCIDENT_STATUS_TONE[incident.status]}
                    icon={INCIDENT_STATUS_ICON[incident.status]}
                    label={INCIDENT_STATUS_LABELS[incident.status]}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                <span className="font-mono">{incident.incidentNumber}</span> · {INCIDENT_TYPE_LABELS[incident.incidentType]} ·{' '}
                {incident.location} · {formatIncidentDateTime(incident.occurredAt)}
              </p>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  )
}
