import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCheck, Clock, Copy, Send } from 'lucide-react'
import { Button, Card, CardContent, Input, StatusPill } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadedCount, LoadError } from '@/components/shared'
import { PERMISSIONS } from '@/constants'
import { useLoadState, usePermissions, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { formatDate } from '@/utils'
import * as welcomeService from '@/features/hr/welcome/welcomeService'
import * as recruitmentService from '../recruitmentService'
import type { OnboardingChecklist } from '@/types'

/** How many required documents are still outstanding — the same rule the server closes on. */
function outstandingMandatory(checklist: OnboardingChecklist): number {
  return checklist.documentChecklist.filter((item) => item.tier === 'mandatory' && item.status === 'pending').length
}

/**
 * Open onboarding checklists — one per hire, created automatically when a
 * candidate reaches Hired.
 */
export function OnboardingListPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { can } = usePermissions()
  const [rows, setRows] = useState<OnboardingChecklist[] | null>(null)
  const [sendingId, setSendingId] = useState<string | null>(null)
  /**
   * welcome-portal.md §3.3 step 2 / §10.9 (v1.7) — the link each issue/reissue
   * returned, keyed by checklist id. Interim while Fonnte isn't connected (F4).
   * Memory only, on purpose: the raw token exists in that one response and is
   * never persisted, so a reload drops it and Resend mints a fresh one.
   */
  const [links, setLinks] = useState<Record<string, { url: string; expiresAt: string }>>({})
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    return recruitmentService.subscribeToOnboardingChecklists(setRows, fail)
  }, [attempt, fail])

  /**
   * welcome-portal.md §3.3 step 2. The employee record has to exist first:
   * reaching Hired creates this checklist but deliberately not the employee
   * (candidate data has no NIK, contract type or probation), and the welcome
   * link writes into that record. The server enforces the same precondition.
   */
  async function sendLink(row: OnboardingChecklist) {
    const resend = Boolean(row.welcomeInviteSentAt)
    setSendingId(row.id)
    try {
      const result = resend
        ? await welcomeService.reissueWelcomeInvite(row.id)
        : await welcomeService.issueWelcomeInvite(row.id)
      const link = result.link
      if (link) setLinks((current) => ({ ...current, [row.id]: { url: link, expiresAt: result.expiresAt } }))
      toast[result.delivered ? 'success' : 'warning'](
        result.delivered
          ? tx('Welcome link sent to {candidateName}.', { candidateName: row.candidateName })
          : link
            ? tx("Link created. WhatsApp isn't connected — copy the link below and send it to the hire.")
            : tx('Link created, but the WhatsApp message did not send. Check the phone number on the employee record.'),
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not send the welcome link.'))
    } finally {
      setSendingId(null)
    }
  }

  async function copyLink(url: string, input: HTMLInputElement | null) {
    try {
      await navigator.clipboard.writeText(url)
      toast.success(tx('Link copied.'))
    } catch {
      // Clipboard API blocked (insecure origin, permissions) — leave it selected.
      input?.select()
      toast.warning(tx('Could not copy automatically. The link is selected — press Ctrl+C.'))
    }
  }

  const openCount = (rows ?? []).filter((row) => row.status !== 'completed').length
  const canInvite = can(PERMISSIONS.EMPLOYEES_INVITE)

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('Onboarding')}</h1>
        <p className="text-sm text-muted-foreground">
          <LoadedCount ready={rows !== null} failure={failure}>
            {tx('{openCount} in progress · {value} complete', { openCount, value: (rows ?? []).length - openCount })}
          </LoadedCount>
        </p>
      </div>

      {failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText={tx('Onboarding checklists are limited to HR and above.')}
        />
      ) : rows === null ? (
        <ListSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          title={tx('Nobody onboarding')}
          description={tx('A checklist is created automatically when a candidate is marked Hired.')}
        />
      ) : (
        rows.map((row) => {
          const outstanding = outstandingMandatory(row)
          const sent = Boolean(row.welcomeInviteSentAt)
          const showInvite = canInvite && row.status !== 'completed'
          const link = canInvite ? links[row.id] : undefined
          const inputId = `welcome-link-${row.id}`
          return (
            <Card key={row.id} className="cursor-pointer" onClick={() => navigate(`/recruitment/onboarding/${row.id}`)}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{row.candidateName}</p>
                  <p className="text-sm text-muted-foreground">
                    {row.joinDate ? tx('Joins {joinDate}', { joinDate: row.joinDate }) : tx('No join date')} ·{' '}
                    {row.employeeId ? tx('Employee record created') : tx('No employee record yet')}
                    {sent ? ` ${tx('· Welcome link sent')}` : ''}
                  </p>
                  {showInvite && !row.employeeId ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {tx('Open this checklist and create the employee record before sending the welcome link.')}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {row.status === 'completed' ? (
                    <StatusPill tone="closed" icon={CheckCheck} label={tx('Complete')} />
                  ) : (
                    <StatusPill
                      tone={outstanding === 0 ? 'success' : 'warning'}
                      icon={Clock}
                      label={outstanding === 0 ? tx('Ready to close') : tx('{outstanding} required outstanding', { outstanding })}
                    />
                  )}
                  {showInvite ? (
                    <Button
                      variant="secondary"
                      disabled={!row.employeeId || sendingId === row.id}
                      onClick={(event) => {
                        event.stopPropagation()
                        void sendLink(row)
                      }}
                    >
                      <Send className="mr-2 h-4 w-4" aria-hidden="true" />
                      {sendingId === row.id ? tx('Sending…') : sent ? tx('Resend welcome link') : tx('Send welcome link')}
                    </Button>
                  ) : null}
                  <Button variant="secondary" onClick={() => navigate(`/recruitment/onboarding/${row.id}`)}>
                    {tx('Open::verb')}
                  </Button>
                </div>
                {link ? (
                  // The whole card navigates on click; nothing in here should.
                  <div className="flex w-full flex-col gap-2" onClick={(event) => event.stopPropagation()}>
                    <label htmlFor={inputId} className="text-xs font-medium text-muted-foreground">
                      {tx('Welcome link')}
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        id={inputId}
                        readOnly
                        value={link.url}
                        className="min-w-0 flex-1 font-mono text-xs"
                        onFocus={(event) => event.currentTarget.select()}
                      />
                      <Button
                        variant="secondary"
                        onClick={() => void copyLink(link.url, document.getElementById(inputId) as HTMLInputElement | null)}
                      >
                        <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
                        {tx('Copy link')}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {tx('Valid until {expiresAt} · personal to {candidateName} — share it only with them. It is shown once; Resend issues a new one.', { expiresAt: formatDate(link.expiresAt), candidateName: row.candidateName })}
                    </p>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          )
        })
      )}
    </div>
  )
}
