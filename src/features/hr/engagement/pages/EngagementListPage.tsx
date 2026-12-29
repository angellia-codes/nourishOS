import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLoadState } from '@/hooks'
import { PartyPopper, Plus } from 'lucide-react'
import { Button, Card, CardContent, StatusPill } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadError, PermissionGuard } from '@/components/shared'
import { PERMISSIONS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import * as engagementService from '../engagementService'
import { ENGAGEMENT_STATUS_ICON, ENGAGEMENT_STATUS_LABELS, ENGAGEMENT_STATUS_TONE, formatIdr } from '../engagementFormat'
import type { EmployeeEngagement } from '@/types'

/** An incident cannot be dated in the future — same TODAY convention every other HR form page uses. */
const TODAY = new Date().toISOString().slice(0, 10)

function EngagementRow({ row, onClick }: { row: EmployeeEngagement; onClick: () => void }) {
  useLang()
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <button type="button" onClick={onClick} className="min-w-0 flex-1 text-left">
          <p className="truncate font-medium text-foreground">{row.name}</p>
          <p className="text-xs text-muted-foreground">
            {tx('{eventDate} · {cost} · {participantEmployeeIdsCount} participant{s}', { eventDate: row.eventDate, cost: formatIdr(row.cost), participantEmployeeIdsCount: row.participantEmployeeIds.length, s: row.participantEmployeeIds.length === 1 ? '' : 's' })}
          </p>
        </button>
        <StatusPill
          tone={ENGAGEMENT_STATUS_TONE[row.status]}
          icon={ENGAGEMENT_STATUS_ICON[row.status]}
          label={ENGAGEMENT_STATUS_LABELS[row.status]}
        />
      </CardContent>
    </Card>
  )
}

/** Employee Engagement — company events/activities, cost and participants. HR-only (rules-gated). */
export function EngagementListPage() {
  useLang()
  const navigate = useNavigate()
  const [rows, setRows] = useState<EmployeeEngagement[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(
    () =>
      engagementService.subscribeToEngagements(setRows, fail),
    [attempt, fail],
  )

  const { upcoming, past } = useMemo(() => {
    const active = (rows ?? []).filter((row) => !row.isArchived)
    return {
      upcoming: active.filter((row) => row.status === 'planned' && row.eventDate >= TODAY),
      past: active.filter((row) => row.status !== 'planned' || row.eventDate < TODAY),
    }
  }, [rows])

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Employee Engagement')}</h1>
          <p className="text-sm text-muted-foreground">{tx('Company events and activities, cost and participants.')}</p>
        </div>
        <PermissionGuard permission={PERMISSIONS.EMPLOYEE_ENGAGEMENT_MANAGE}>
          <Button onClick={() => navigate('/hr/engagement/new')}>
            <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
            {tx('New Event')}
          </Button>
        </PermissionGuard>
      </div>

      {failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText={tx('Your account cannot read Employee Engagement records.')}
        />
      ) : rows === null ? (
        <ListSkeleton />
      ) : upcoming.length === 0 && past.length === 0 ? (
        <EmptyState
          icon={<PartyPopper className="h-8 w-8" aria-hidden="true" />}
          title={tx('No events yet')}
          description={tx('Record a company event or activity to start tracking its cost and participants.')}
          action={
            <PermissionGuard permission={PERMISSIONS.EMPLOYEE_ENGAGEMENT_MANAGE}>
              <Button variant="secondary" onClick={() => navigate('/hr/engagement/new')}>
                {tx('Record an event')}
              </Button>
            </PermissionGuard>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{tx('Upcoming')}</h2>
            {upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">{tx('Nothing planned.')}</p>
            ) : (
              upcoming.map((row) => (
                <EngagementRow key={row.id} row={row} onClick={() => navigate(`/hr/engagement/${row.id}`)} />
              ))
            )}
          </div>
          <div className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{tx('Past')}</h2>
            {past.length === 0 ? (
              <p className="text-sm text-muted-foreground">{tx('Nothing yet.')}</p>
            ) : (
              past.map((row) => (
                <EngagementRow key={row.id} row={row} onClick={() => navigate(`/hr/engagement/${row.id}`)} />
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}
