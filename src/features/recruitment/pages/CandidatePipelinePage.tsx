import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import { Button, Card, CardContent, StatusPill } from '@/components/ui'
import { BoardSkeleton, EmptyState, LoadedCount, LoadError } from '@/components/shared'
import { PERMISSIONS } from '@/constants'
import { useLoadState, usePermissions, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import * as recruitmentService from '../recruitmentService'
import {
  ACTIVE_STAGES,
  CANDIDATE_STAGE_ICON,
  CANDIDATE_STAGE_TONE,
  CLOSED_STAGES,
  daysInStage,
} from '../recruitmentFormat'
import { CANDIDATE_STAGE_LABELS, type Candidate, type CandidateStage } from '@/types'

/**
 * The pipeline board — HR_OPERATIONS.md 9.4-F03. One column per active stage,
 * scrolling horizontally rather than squeezing six columns onto a phone.
 *
 * Stage moves happen on the candidate's own page, not by dragging: a hire needs
 * a join date and a rejection wants a reason, so every move is a small form
 * rather than a drop target. That also keeps a drag-and-drop dependency out of
 * the bundle for a board most people will read more often than they rearrange.
 */
export function CandidatePipelinePage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { can } = usePermissions()

  const [rows, setRows] = useState<Candidate[] | null>(null)
  const [showClosed, setShowClosed] = useState(false)
  const [deletingRejected, setDeletingRejected] = useState(false)

  const canDelete = can(PERMISSIONS.RECRUITMENT_DELETE)

  /**
   * One click, N calls to the same deleteCandidate callable the candidate
   * detail page uses — no new backend endpoint, since the callable already
   * enforces the ST-07-only + permission rules per candidate. A partial
   * failure (a candidate someone else just moved out of Rejected mid-loop)
   * is reported rather than silently swallowed; the live subscription below
   * reflects whatever actually got deleted either way.
   */
  async function handleDeleteAllRejected(candidates: Candidate[]) {
    if (
      !window.confirm(
        tx('Delete all {candidatesCount} rejected candidate{s}? This cannot be undone.', { candidatesCount: candidates.length, s: candidates.length === 1 ? '' : 's' }),
      )
    ) {
      return
    }
    setDeletingRejected(true)
    let failed = 0
    for (const candidate of candidates) {
      try {
        await recruitmentService.deleteCandidate(candidate.id)
      } catch {
        failed += 1
      }
    }
    setDeletingRejected(false)
    if (failed > 0) {
      toast.error(tx('{failed} of {candidatesCount} candidates could not be deleted.', { failed, candidatesCount: candidates.length }))
    } else {
      toast.success(tx('{candidatesCount} rejected candidate{s} deleted.', { candidatesCount: candidates.length, s: candidates.length === 1 ? '' : 's' }))
    }
  }
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    return recruitmentService.subscribeToCandidates(setRows, fail)
  }, [attempt, fail])

  const byStage = useMemo(() => {
    const groups = new Map<CandidateStage, Candidate[]>()
    for (const candidate of rows ?? []) {
      const existing = groups.get(candidate.currentStage)
      if (existing) existing.push(candidate)
      else groups.set(candidate.currentStage, [candidate])
    }
    return groups
  }, [rows])

  const stages = showClosed ? [...ACTIVE_STAGES, ...CLOSED_STAGES] : ACTIVE_STAGES
  const activeCount = (rows ?? []).filter((row) => ACTIVE_STAGES.includes(row.currentStage)).length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Candidates')}</h1>
          <p className="text-sm text-muted-foreground">
            <LoadedCount ready={rows !== null} failure={failure}>
              {tx('{activeCount} in the pipeline · {value} closed', { activeCount, value: (rows ?? []).length - activeCount })}
            </LoadedCount>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setShowClosed((current) => !current)}>
            {showClosed ? tx('Hide closed') : tx('Show rejected & withdrawn')}
          </Button>
          {can(PERMISSIONS.RECRUITMENT_CREATE) && (
            <Button onClick={() => navigate('/recruitment/candidates/new')}>
              <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
              {tx('Add candidate')}
            </Button>
          )}
        </div>
      </div>

      {failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText={tx('Candidate records are limited to HR and above.')}
        />
      ) : rows === null ? (
        <BoardSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          title={tx('No candidates yet')}
          description={tx("Candidates are added against an approved requisition — start from Requisitions if there isn't an open vacancy yet.")}
          action={
            <Button variant="secondary" onClick={() => navigate('/recruitment/requisitions')}>
              {tx('Go to Requisitions')}
            </Button>
          }
        />
      ) : (
        // The board itself scrolls, not the page: horizontal page scroll makes
        // every other element on screen drift too.
        <div className="-mx-4 overflow-x-auto px-4 pb-2">
          <div className="flex min-w-max gap-3">
            {stages.map((stage) => {
              const column = byStage.get(stage) ?? []
              return (
                <section key={stage} className="flex w-64 shrink-0 flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <StatusPill
                      tone={CANDIDATE_STAGE_TONE[stage]}
                      icon={CANDIDATE_STAGE_ICON[stage]}
                      label={CANDIDATE_STAGE_LABELS[stage]}
                    />
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-muted-foreground">{column.length}</span>
                      {stage === 'ST-07' && canDelete && column.length > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-1.5"
                          disabled={deletingRejected}
                          onClick={() => handleDeleteAllRejected(column)}
                          aria-label={tx('Delete all rejected candidates')}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {column.length === 0 ? (
                    <p className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
                      {tx('Empty')}
                    </p>
                  ) : (
                    column.map((candidate) => (
                      <Card
                        key={candidate.id}
                        className="cursor-pointer"
                        onClick={() => navigate(`/recruitment/candidates/${candidate.id}`)}
                      >
                        <CardContent className="flex flex-col gap-1 p-3">
                          <p className="font-mono text-[11px] text-muted-foreground">{candidate.candidateNumber}</p>
                          <p className="truncate text-sm font-medium text-foreground">{candidate.fullName}</p>
                          <p className="truncate text-xs text-muted-foreground">{candidate.positionApplied}</p>
                          {(candidate.discSummary || candidate.appliedVia === 'portal') && (
                            <p className="flex gap-1 text-[11px] text-muted-foreground">
                              {candidate.appliedVia === 'portal' && (
                                <span className="rounded bg-sunken px-1.5 py-0.5">{tx('Portal')}</span>
                              )}
                              {candidate.discSummary && (
                                <span className="rounded bg-sunken px-1.5 py-0.5 font-mono">
                                  DISC {candidate.discSummary}
                                </span>
                              )}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {tx('{stageChangedAt} day{s} in stage', { stageChangedAt: daysInStage(candidate.stageChangedAt), s: daysInStage(candidate.stageChangedAt) === 1 ? '' : 's' })}
                          </p>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </section>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
