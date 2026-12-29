import { useEffect, useState } from 'react'
import { Activity } from 'lucide-react'
import { Timeline, TimelineItem } from '@/components/ui'
import { useLoadState } from '@/hooks'
import { formatRelativeTime } from '@/utils'
import { DashboardWidget } from './DashboardWidget'
import * as activityService from '@/features/communications/activity/activityService'
import type { ActivityFeedEntry } from '@/types'
import { txServer } from '@/lib/i18n'

const MAX_ROWS = 5

/**
 * dashboard.md §15 "Team Activity" — communications.md §10's company-wide
 * feed, top five. No standalone page (removed by request) — this widget is
 * the only surface, presented like the audit-log Timeline embedded on
 * EmployeeProfilePage.tsx (title + relative time, not a clickable row) rather
 * than a browsable list of its own.
 */
export function TeamActivityWidget() {
  const [entries, setEntries] = useState<ActivityFeedEntry[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(
    () =>
      activityService.subscribeToActivityFeed(MAX_ROWS, setEntries, fail),
    [attempt, fail],
  )

  return (
    <DashboardWidget
      title={{ en: 'Team Activity', id: 'Aktivitas Tim' }}
      icon={Activity}
      count={entries === null ? undefined : entries.length}
      loading={entries === null}
      failure={failure}
      onRetry={retry}
      emptyText={{ en: 'No recent activity.', id: 'Belum ada aktivitas.' }}
    >
      <Timeline>
        {(entries ?? []).map((entry) => (
          <TimelineItem key={entry.id} title={txServer(entry.title)} timestamp={formatRelativeTime(entry.createdAt)} />
        ))}
      </Timeline>
    </DashboardWidget>
  )
}
