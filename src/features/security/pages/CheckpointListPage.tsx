import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShieldCheck, ChevronRight, AlertTriangle, Pencil, Plus } from 'lucide-react'
import { Button, Card, CardContent, Select, StatusPill } from '@/components/ui'
import { useAuth, useLoadState } from '@/hooks'
import { EmptyState, ListSkeleton, LoadError, PermissionGuard } from '@/components/shared'
import { OUTLETS, PERMISSIONS } from '@/constants'
import * as securityService from '@/features/security/services/securityService'
import { outletName } from '@/features/security/securityFormat'
import { tx, useLang } from '@/lib/i18n'
import { formatRelativeTime, isPast } from '@/utils'
import type { Checkpoint } from '@/types'

function isOverdue(checkpoint: Checkpoint): boolean {
  if (!checkpoint.lastVisitedAt) return true
  const dueAt = new Date(checkpoint.lastVisitedAt).getTime() + checkpoint.scheduleIntervalMinutes * 60 * 1000
  return isPast(new Date(dueAt))
}

export function CheckpointListPage() {
  useLang()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [checkpoints, setCheckpoints] = useState<Checkpoint[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()
  const [outletFilter, setOutletFilter] = useState(profile?.outletId ?? '')

  useEffect(() => {
    return securityService.subscribeToActiveCheckpoints(setCheckpoints, fail)
  }, [attempt, fail])

  // Pre-2026-08-20 checkpoints may have no outletId. They stay visible under
  // every outlet, so the default filter never hides one that needs a patrol.
  const visible = useMemo(
    () => (checkpoints ?? []).filter((c) => !outletFilter || !c.outletId || c.outletId === outletFilter),
    [checkpoints, outletFilter],
  )

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Patrol Checkpoints')}</h1>
          <p className="text-sm text-muted-foreground">{tx('Select a checkpoint to log your patrol.')}</p>
        </div>
        <PermissionGuard permission={PERMISSIONS.CHECKPOINTS_MANAGE}>
          <Button onClick={() => navigate('/security/checkpoints/new')}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {tx('Add checkpoint')}
          </Button>
        </PermissionGuard>
      </div>

      <Select
        aria-label={tx('Filter by outlet')}
        value={outletFilter}
        onChange={(event) => setOutletFilter(event.target.value)}
      >
        <option value="">{tx('All outlets')}</option>
        {OUTLETS.map((outlet) => (
          <option key={outlet.id} value={outlet.id}>
            {outlet.name}
          </option>
        ))}
      </Select>

      {failure ? (
        <LoadError failure={failure} onRetry={retry} />
      ) : checkpoints === null ? (
        <ListSkeleton />
      ) : checkpoints.length === 0 ? (
        <EmptyState
          title={tx('No checkpoints registered yet')}
          description={tx('Add a checkpoint to start scheduling patrols.')}
          action={
            <PermissionGuard permission={PERMISSIONS.CHECKPOINTS_MANAGE}>
              <Button variant="secondary" onClick={() => navigate('/security/checkpoints/new')}>
                {tx('Add a checkpoint')}
              </Button>
            </PermissionGuard>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          title={tx('No checkpoints at this outlet')}
          description={tx('Choose another outlet, or show them all.')}
          action={
            <Button variant="secondary" onClick={() => setOutletFilter('')}>
              {tx('Show all outlets')}
            </Button>
          }
        />
      ) : (
        visible.map((checkpoint) => {
          const overdue = isOverdue(checkpoint)
          return (
            <Card
              key={checkpoint.id}
              className="cursor-pointer transition-colors duration-150 hover:border-primary/40"
              onClick={() => navigate(`/security/checkpoints/${checkpoint.id}/patrol`)}
            >
              <CardContent className="flex items-center gap-4 p-4">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-foreground">
                      {checkpoint.name}
                      {/* Pre-2026-08-20 checkpoints may have no outletId — omit the label rather than show "undefined". */}
                      {checkpoint.outletId && (
                        <span className="font-normal text-muted-foreground"> &middot; {outletName(checkpoint.outletId)}</span>
                      )}
                    </p>
                    <StatusPill
                      tone={overdue ? 'warning' : 'success'}
                      icon={overdue ? AlertTriangle : ShieldCheck}
                      label={overdue ? tx('Overdue') : tx('On Time')}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {checkpoint.lastVisitedAt
                      ? tx('Last patrolled {lastVisitedAt}{value}', { lastVisitedAt: formatRelativeTime(checkpoint.lastVisitedAt), value: checkpoint.lastVisitedByName ? ` ${tx('by {lastVisitedByName}', { lastVisitedByName: checkpoint.lastVisitedByName })}` : '' })
                      : tx('Never patrolled')}
                  </p>
                </div>

                <PermissionGuard permission={PERMISSIONS.CHECKPOINTS_MANAGE}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={(e) => {
                      // Row itself navigates to the patrol capture screen — this
                      // button must not also trigger that.
                      e.stopPropagation()
                      navigate(`/security/checkpoints/${checkpoint.id}/edit`)
                    }}
                  >
                    <Pencil className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    {tx('Edit')}
                  </Button>
                </PermissionGuard>

                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </CardContent>
            </Card>
          )
        })
      )}
    </div>
  )
}
