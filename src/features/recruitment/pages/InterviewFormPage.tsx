import { ApiError } from '@/services/api'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select } from '@/components/ui'
import { EmptyState, FormSkeleton, LoadError } from '@/components/shared'
import { COLLECTIONS, INTERVIEWER_ROLES, PERMISSIONS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import { queryDocuments, where } from '@/services/firestore'
import { useLoadState, usePermissions, useToast } from '@/hooks'
import * as recruitmentService from '../recruitmentService'
import { CANDIDATE_STAGE_LABELS, type Candidate, type CandidateStage, type UserProfile } from '@/types'

/**
 * Schedule an interview — HR_OPERATIONS.md 9.4-F05.
 *
 * Writes the interview, a calendar event and a task for the interviewer in one
 * call. If the interviewer already has something in that slot the server
 * refuses once with the conflict message; confirming resubmits with an override
 * reason, the same two-step the Calendar form uses.
 */
export function InterviewFormPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { can } = usePermissions()
  const { candidateId } = useParams<{ candidateId: string }>()

  const [candidate, setCandidate] = useState<Candidate | null>(null)
  // The user doc's id is the uid; UserProfile.uid is only populated for the
  // signed-in profile, so the doc id is what identifies an interviewer here.
  const [interviewers, setInterviewers] = useState<Array<UserProfile & { id: string }>>([])
  const [stage, setStage] = useState<CandidateStage>('ST-03')
  const [interviewerUid, setInterviewerUid] = useState('')
  const [scheduledAt, setScheduledAt] = useState('')
  const [durationMinutes, setDurationMinutes] = useState('45')
  const [location, setLocation] = useState('')

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [conflict, setConflict] = useState<string | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    let cancelled = false
    setLoading(true)

    async function load() {
      try {
        const [row, users] = await Promise.all([
          candidateId ? recruitmentService.getCandidate(candidateId) : Promise.resolve(null),
          queryDocuments<UserProfile & { id: string }>(COLLECTIONS.USERS, [
            where('status', '==', 'active'),
            where('roleId', 'in', INTERVIEWER_ROLES),
          ]),
        ])
        if (cancelled) return
        setCandidate(row)
        setInterviewers(users)
      } catch (error) {
        if (!cancelled) fail(error)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [candidateId, attempt, fail])

  const canSubmit = interviewerUid !== '' && scheduledAt !== '' && location.trim() !== ''

  async function handleSchedule(overrideReason?: string) {
    if (!canSubmit || !candidateId) return
    setSubmitting(true)
    try {
      await recruitmentService.scheduleInterview({
        candidateId,
        stage,
        interviewerUid,
        // datetime-local has no zone; the browser's own zone is the right one
        // here — whoever schedules it is in the same place as the interview.
        scheduledAt: new Date(scheduledAt).toISOString(),
        durationMinutes: Number(durationMinutes),
        location: location.trim(),
        overrideReason,
      })
      toast.success(tx('Interview scheduled.'))
      navigate(`/recruitment/candidates/${candidateId}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : tx('Could not schedule the interview.')
      if (!overrideReason && error instanceof ApiError && error.serverMessage.includes('overlapping commitment')) {
        setConflict(message)
      } else {
        toast.error(message)
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (!can(PERMISSIONS.RECRUITMENT_UPDATE)) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Lock className="h-8 w-8" aria-hidden="true" />}
          title={tx('No access')}
          description={tx("Your role can't schedule interviews.")}
          action={
            <Button variant="secondary" onClick={() => navigate('/recruitment/candidates')}>
              {tx('Back to candidates')}
            </Button>
          }
        />
      </div>
    )
  }

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-2xl" />

  if (loading) return <FormSkeleton className="max-w-2xl" />

  if (!candidate) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          title={tx('Not found')}
          description={tx('That candidate no longer exists.')}
          action={
            <Button variant="secondary" onClick={() => navigate('/recruitment/candidates')}>
              {tx('Back to candidates')}
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardHeader>
        <CardTitle>{tx('Schedule interview — {fullName}', { fullName: candidate.fullName })}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {tx("Adds a calendar event for the interviewer and a task to record the score afterwards. The candidate is contacted separately — automated WhatsApp invitations aren't wired up.")}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="interviewStage">{tx('Stage *')}</Label>
            <Select id="interviewStage" value={stage} onChange={(e) => setStage(e.target.value as CandidateStage)}>
              <option value="ST-03">{CANDIDATE_STAGE_LABELS['ST-03']}</option>
              <option value="ST-04">{CANDIDATE_STAGE_LABELS['ST-04']}</option>
              <option value="ST-04B">{CANDIDATE_STAGE_LABELS['ST-04B']}</option>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="interviewer">{tx('Interviewer *')}</Label>
            <Select id="interviewer" value={interviewerUid} onChange={(e) => setInterviewerUid(e.target.value)}>
              <option value="">{tx('Select…')}</option>
              {interviewers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.displayName || user.email}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="interviewAt">{tx('Date & time *')}</Label>
            <Input
              id="interviewAt"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => {
                setScheduledAt(e.target.value)
                setConflict(null)
              }}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="interviewDuration">{tx('Duration (minutes) *')}</Label>
            <Input
              id="interviewDuration"
              type="number"
              min={15}
              max={480}
              step={15}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="interviewLocation">{tx('Location *')}</Label>
          <Input
            id="interviewLocation"
            value={location}
            maxLength={200}
            placeholder={tx('e.g. BOH meeting room, or a video link')}
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>

        {conflict && (
          <div className="rounded-md border border-status-pending bg-sunken p-3 text-sm text-foreground">
            <p>{conflict}</p>
            <div className="mt-2 flex gap-2">
              <Button variant="secondary" onClick={() => handleSchedule(tx('Scheduled over an existing commitment.'))} loading={submitting}>
                {tx('Schedule anyway')}
              </Button>
              <Button variant="ghost" onClick={() => setConflict(null)} disabled={submitting}>
                {tx('Pick another time')}
              </Button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => navigate(`/recruitment/candidates/${candidateId}`)} disabled={submitting}>
            {tx('Cancel')}
          </Button>
          <Button onClick={() => handleSchedule()} disabled={!canSubmit} loading={submitting}>
            {tx('Schedule')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
