import { useEffect, useMemo, useState } from 'react'
import { Briefcase } from 'lucide-react'
import { StatusPill } from '@/components/ui'
import { useLoadState } from '@/hooks'
import { OUTLETS } from '@/constants'
import * as recruitmentService from '@/features/recruitment/recruitmentService'
import { URGENCY_ICON, URGENCY_TONE } from '@/features/recruitment/recruitmentFormat'
import { tx, useLang } from '@/lib/i18n'
import { codeLabel } from '@/constants/statuses'
import { DashboardWidget, WidgetRow } from './DashboardWidget'
import type { Requisition } from '@/types'

const MAX_ROWS = 5
const OPEN_STAGES = ['open', 'sourcing', 'interviewing', 'offering']
const OUTLET_NAMES: Record<string, string> = Object.fromEntries(OUTLETS.map((o) => [o.id, o.name]))

/**
 * employee-requisition.md §9 — the "Open Positions" dashboard widget the doc
 * asks for, previously unbuilt. Approved requisitions whose vacancy is still
 * live, sorted by target join date (most urgent first).
 */
export function OpenPositionsWidget() {
  useLang()
  const [requisitions, setRequisitions] = useState<Requisition[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    return recruitmentService.subscribeToRequisitions(
      setRequisitions,
      fail,
    )
  }, [attempt, fail])

  const open = useMemo(
    () =>
      (requisitions ?? [])
        .filter((r) => r.status === 'approved' && r.vacancyStage && OPEN_STAGES.includes(r.vacancyStage))
        .sort((a, b) => a.targetJoinDate.localeCompare(b.targetJoinDate)),
    [requisitions],
  )

  return (
    <DashboardWidget
      title={{ en: 'Open Positions', id: 'Lowongan Terbuka' }}
      icon={Briefcase}
      count={requisitions === null ? undefined : open.length}
      viewAllTo="/recruitment/requisitions"
      loading={requisitions === null}
      failure={failure}
      onRetry={retry}
      emptyText={{ en: 'No open vacancies right now.', id: 'Tidak ada lowongan terbuka saat ini.' }}
    >
      <div className="flex flex-col gap-2">
        {open.slice(0, MAX_ROWS).map((requisition) => (
          <WidgetRow key={requisition.id} to={`/recruitment/requisitions/${requisition.id}`}>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">
                {requisition.openings - requisition.filledCount} × {requisition.position}
              </p>
              <p className="text-xs text-muted-foreground">
                {tx('{outletId} · Target {targetJoinDate}', { outletId: OUTLET_NAMES[requisition.outletId] ?? requisition.outletId, targetJoinDate: requisition.targetJoinDate })}
              </p>
            </div>
            <StatusPill
              tone={URGENCY_TONE[requisition.urgency]}
              icon={URGENCY_ICON[requisition.urgency]}
              label={codeLabel(requisition.urgency)}
            />
          </WidgetRow>
        ))}
      </div>
    </DashboardWidget>
  )
}
