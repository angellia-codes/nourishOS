import { useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Button, Card, CardContent, CardHeader, CardTitle, Label, Select } from '@/components/ui'
import { LoadError } from '@/components/shared'
import { useAuth, useLoadState } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { callFunction } from '@/services/api'
import { auth } from '@/services/firebase'
import {
  ROUTES,
  OUTLETS,
  DEPARTMENTS,
  OUTLET_DEPARTMENTS,
  positionsFor,
  POSITION_LABELS,
  optionsFor,
} from '@/constants'

interface NameOption {
  employeeId: string
  label: string
}

/**
 * First-run registration for a signed-in account with no users/{uid} profile.
 *
 * Deviates from AUTHENTICATION.md §5, which specifies HR-provisioned accounts
 * and no self-registration — that provisioning flow has no UI yet, so this is
 * the only way anyone but the bootstrap superAdmin gets in.
 *
 * Outlet → Department → Position → Name narrow in that order
 * (OUTLETS_DEPARTMENTS.md §1/§2, POSITIONS.md §3). Names come from the employee
 * register through listRegistrationNames, because this account cannot read
 * /employees yet. registerUser takes only the employee id and works out the
 * outlet, department and role from that record.
 */
export function RegisterPage() {
  useLang()
  const { user, profile, status, loading } = useAuth()
  const navigate = useNavigate()

  const [outletId, setOutletId] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [position, setPosition] = useState('')
  const [names, setNames] = useState<NameOption[] | null>(null)
  const [employeeId, setEmployeeId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const departmentOptions = useMemo(
    () => optionsFor(OUTLET_DEPARTMENTS[outletId] ?? [], DEPARTMENTS),
    [outletId],
  )
  const positionOptions = useMemo(() => positionsFor(outletId, departmentId), [outletId, departmentId])
  const { failure, attempt, fail, retry } = useLoadState(`${outletId}/${departmentId}/${position}`)

  useEffect(() => {
    setError(null)
    setNames(null)
    setEmployeeId('')
    if (position === '') return
    let cancelled = false
    callFunction<{ names: NameOption[] }>('listRegistrationNames', { outletId, departmentId, position })
      .then((result) => {
        if (!cancelled) setNames(result.names)
      })
      .catch((loadError) => {
        if (!cancelled) fail(loadError)
      })
    return () => {
      cancelled = true
    }
  }, [outletId, departmentId, position, attempt, fail])

  if (status === 'unauthenticated') {
    return <Navigate to={ROUTES.LOGIN} replace />
  }
  // Already provisioned — nothing to register. Covers a bookmarked /register
  // and the moment the profile subscription delivers the doc just written.
  if (!loading && profile) {
    return <Navigate to={ROUTES.DASHBOARD} replace />
  }

  const canSubmit = employeeId !== ''

  function namePlaceholder() {
    if (position === '') return tx('Select a position first')
    if (names === null) return tx('Loading names…')
    return names.length === 0 ? tx('No names available') : tx('Select your name…')
  }

  async function handleRegister() {
    if (!canSubmit) return
    setSubmitting(true)
    setError(null)
    try {
      await callFunction('registerUser', { employeeId })

      // syncUserClaims writes role/departmentId/outletId onto the ID token,
      // and firestore.rules reads them from there — force a refresh so the
      // first dashboard read isn't denied by a token minted before the
      // profile existed.
      // ponytail: single refresh, no retry. The claims trigger runs async, so
      // a slow cold start can still lose the race — the fix then is a page
      // reload. Add a short poll on getIdTokenResult().claims.role if that
      // shows up in practice.
      await auth.currentUser?.getIdToken(true)

      navigate(ROUTES.DASHBOARD, { replace: true })
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : tx('Registration failed. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>{tx('Complete your registration')}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {tx('Signed in as {email}. Tell us where you work — your position decides what you can access.', { email: user?.email })}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="registerOutlet">{tx('Outlet *')}</Label>
          <Select
            id="registerOutlet"
            value={outletId}
            onChange={(e) => {
              setOutletId(e.target.value)
              setDepartmentId('')
              setPosition('')
            }}
          >
            <option value="">{tx('Select an outlet…')}</option>
            {OUTLETS.map((outlet) => (
              <option key={outlet.id} value={outlet.id}>
                {outlet.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="registerDepartment">{tx('Department *')}</Label>
          <Select
            id="registerDepartment"
            value={departmentId}
            disabled={outletId === ''}
            onChange={(e) => {
              setDepartmentId(e.target.value)
              setPosition('')
            }}
          >
            <option value="">{outletId === '' ? tx('Select an outlet first') : tx('Select a department…')}</option>
            {departmentOptions.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="registerPosition">{tx('Position *')}</Label>
          <Select
            id="registerPosition"
            value={position}
            disabled={departmentId === ''}
            onChange={(e) => setPosition(e.target.value)}
          >
            <option value="">{departmentId === '' ? tx('Select a department first') : tx('Select a position…')}</option>
            {positionOptions.map((id) => (
              <option key={id} value={id}>
                {POSITION_LABELS[id]}
              </option>
            ))}
          </Select>
        </div>

        {failure ? (
          <LoadError failure={failure} onRetry={retry} />
        ) : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="registerName">{tx('Name *')}</Label>
            <Select
              id="registerName"
              value={employeeId}
              disabled={!names?.length}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              <option value="">{namePlaceholder()}</option>
              {names?.map((name) => (
                <option key={name.employeeId} value={name.employeeId}>
                  {name.label}
                </option>
              ))}
            </Select>
            {names !== null && (
              <p className="text-sm text-muted-foreground">
                {tx("Can't find your name? Check the choices above, or ask HR to update your employee record.")}
              </p>
            )}
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <Button onClick={handleRegister} disabled={!canSubmit} loading={submitting} className="w-full">
          {tx('Register')}
        </Button>
      </CardContent>
    </Card>
  )
}
