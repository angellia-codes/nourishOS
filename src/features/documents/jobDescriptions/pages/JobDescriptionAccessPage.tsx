import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, Checkbox, Label } from '@/components/ui'
import { EmptyState, FormSkeleton, LoadError } from '@/components/shared'
import { ROLES, ROLE_LABELS } from '@/constants'
import { useLoadState, useRole, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import * as jobDescriptionService from '../jobDescriptionService'
import type { Role } from '@/constants/roles'

const LIST_ROUTE = '/documents/job-descriptions'

/**
 * Which roles may read the Job Descriptions register.
 *
 * This writes systemSettings/jobDescriptionAccess, which is exactly what the
 * firestore.rules `get()` reads — unticking a role revokes the read itself,
 * not just the nav item.
 *
 * superAdmin/director/generalManager are shown ticked and locked: the rule's
 * isElevated() arm lets them through regardless, so offering a toggle that
 * changes nothing would be a lie.
 */
const ALWAYS_ALLOWED: Role[] = [ROLES.SUPER_ADMIN, ROLES.DIRECTOR, ROLES.GENERAL_MANAGER]

const SELECTABLE_ROLES = (Object.values(ROLES) as Role[]).filter((role) => !ALWAYS_ALLOWED.includes(role))

export function JobDescriptionAccessPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { isRole } = useRole()
  const isSuperAdmin = isRole(ROLES.SUPER_ADMIN)

  const [selected, setSelected] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)
  const { failure, attempt, fail, retry } = useLoadState()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false

    jobDescriptionService
      .getJobDescriptionAccess()
      .then((access) => {
        if (cancelled) return
        setSelected(access?.roleIds ?? [])
        setLoading(false)
      })
      .catch((error) => {
        // No doc yet is the normal first-run state, and getDocument resolves
        // null for that — a rejection means the read itself failed. Never fall
        // through to an unticked list: saving it would clear the real one.
        if (!cancelled) fail(error)
      })

    return () => {
      cancelled = true
    }
  }, [attempt, fail])

  function toggle(role: Role) {
    setSelected((current) =>
      current.includes(role) ? current.filter((entry) => entry !== role) : [...current, role],
    )
  }

  async function handleSave() {
    setSaving(true)
    try {
      await jobDescriptionService.setJobDescriptionAccess(selected)
      toast.success(tx('Module access updated.'))
      navigate(LIST_ROUTE)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not save access settings.'))
      setSaving(false)
    }
  }

  if (!isSuperAdmin) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Lock className="h-8 w-8" aria-hidden="true" />}
          title={tx('Super admin only')}
          description={tx('Only a super admin can change who has access to job descriptions.')}
          action={
            <Button variant="secondary" onClick={() => navigate(LIST_ROUTE)}>
              {tx('Back to Job Descriptions')}
            </Button>
          }
        />
      </div>
    )
  }

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-2xl" />
  if (loading) return <FormSkeleton className="max-w-2xl" />

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardHeader>
        <CardTitle>{tx('Job Descriptions — Module Access')}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {tx('Tick the roles that may open this module. Anyone not ticked sees an access-restricted message.')}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          {ALWAYS_ALLOWED.map((role) => (
            <div key={role} className="flex items-center gap-3 rounded-md bg-sunken px-3 py-2 opacity-70">
              <Checkbox id={`role-${role}`} checked disabled readOnly />
              <Label htmlFor={`role-${role}`}>{ROLE_LABELS[role]}</Label>
              <span className="ml-auto text-xs text-muted-foreground">{tx('Always allowed')}</span>
            </div>
          ))}

          {SELECTABLE_ROLES.map((role) => (
            <div key={role} className="flex items-center gap-3 px-3 py-2">
              <Checkbox
                id={`role-${role}`}
                checked={selected.includes(role)}
                onChange={() => toggle(role)}
              />
              <Label htmlFor={`role-${role}`}>{ROLE_LABELS[role]}</Label>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => navigate(LIST_ROUTE)} disabled={saving}>
            {tx('Cancel')}
          </Button>
          <Button onClick={handleSave} loading={saving}>
            {tx('Save access')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
