import { useEffect, useState } from 'react'
import { AlertTriangle, ShieldCheck } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, StatusPill } from '@/components/ui'
import { RecordPhotos } from '@/components/shared'
import { tx, useLang } from '@/lib/i18n'
import { formatStampTime } from '@/utils'
import type { PatrolLog } from '@/types'
import * as securityService from '../services/securityService'

/** The last five patrols at a checkpoint with their stamped photos. */
export function RecentPatrols({ checkpointId }: { checkpointId: string }) {
  useLang()
  const [logs, setLogs] = useState<PatrolLog[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    securityService.getRecentPatrolLogs(checkpointId).then(
      (result) => {
        if (!cancelled) setLogs(result)
      },
      () => {
        if (!cancelled) setFailed(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [checkpointId])

  if (!failed && logs === null) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{tx('Recent patrols')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {failed && <p className="text-sm text-muted-foreground">{tx('Recent patrols could not be loaded.')}</p>}
        {logs?.length === 0 && <p className="text-sm text-muted-foreground">{tx('No patrols logged here yet.')}</p>}
        {logs?.map((log) => (
          <div key={log.id} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-foreground">{formatStampTime(new Date(log.createdAt))}</p>
              <StatusPill
                tone={log.withinGeofence ? 'success' : 'warning'}
                icon={log.withinGeofence ? ShieldCheck : AlertTriangle}
                label={log.withinGeofence ? tx('At checkpoint') : tx('{distanceFromCheckpointMeters}m away', { distanceFromCheckpointMeters: log.distanceFromCheckpointMeters })}
              />
            </div>
            {log.notes && <p className="text-sm text-muted-foreground">{log.notes}</p>}
            <RecordPhotos resourceType="patrolLog" resourceId={log.id} label={tx('Patrol')} />
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
