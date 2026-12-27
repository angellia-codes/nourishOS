import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLoadState } from '@/hooks'
import { CheckCheck, Clock } from 'lucide-react'
import { Button, Card, CardContent, StatusPill } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadedCount, LoadError } from '@/components/shared'
import * as offboardingService from '../offboardingService'
import type { OffboardingChecklist } from '@/types'

/** How many required documents are still outstanding — the same rule the server closes on. */
function outstandingMandatory(checklist: OffboardingChecklist): number {
  return checklist.documentChecklist.filter((item) => item.tier === 'mandatory' && item.status === 'pending').length
}

/**
 * Open offboarding checklists — one per exit, created automatically when an
 * employee is archived (employee-onboarding-exit-checklist.md §5).
 */
export function OffboardingListPage() {
  const navigate = useNavigate()
  const [rows, setRows] = useState<OffboardingChecklist[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    return offboardingService.subscribeToOffboardingChecklists(setRows, fail)
  }, [attempt, fail])

  const openCount = (rows ?? []).filter((row) => row.status !== 'completed').length

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Offboarding</h1>
        <p className="text-sm text-muted-foreground">
          <LoadedCount ready={rows !== null} failure={failure}>
            {openCount} in progress · {(rows ?? []).length - openCount} complete
          </LoadedCount>
        </p>
      </div>

      {failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText="Offboarding checklists are limited to HR and above."
        />
      ) : rows === null ? (
        <ListSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Nobody offboarding"
          description="A checklist is created automatically when an employee is archived."
        />
      ) : (
        rows.map((row) => {
          const outstanding = outstandingMandatory(row)
          return (
            <Card key={row.id} className="cursor-pointer" onClick={() => navigate(`/hr/offboarding/${row.id}`)}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{row.employeeName}</p>
                  <p className="text-sm text-muted-foreground">Last day {row.lastWorkingDate}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {row.status === 'completed' ? (
                    <StatusPill tone="closed" icon={CheckCheck} label="Complete" />
                  ) : (
                    <StatusPill
                      tone={outstanding === 0 ? 'success' : 'warning'}
                      icon={Clock}
                      label={outstanding === 0 ? 'Ready to close' : `${outstanding} required outstanding`}
                    />
                  )}
                  <Button variant="secondary" onClick={() => navigate(`/hr/offboarding/${row.id}`)}>
                    Open
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })
      )}
    </div>
  )
}
