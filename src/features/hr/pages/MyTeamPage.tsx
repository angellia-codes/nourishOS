import { useEffect, useMemo, useState } from 'react'
import { Avatar, Badge, Button, Card, CardContent, Input, Select } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadedCount, LoadError } from '@/components/shared'
import { DEPARTMENTS, OUTLETS } from '@/constants'
import { EMPLOYMENT_STATUS_LABELS } from '@/constants/hr'
import { POSITION_LABELS } from '@/constants/positions'
import { useEmployeeScope, useLoadState } from '@/hooks'
import * as employeeService from '@/features/hr/services/employeeService'
import { formatIsoDate, isContractExpiringSoon, isProbationEndingSoon } from '@/features/hr/utils/employeeIndicators'
import { tx, useLang } from '@/lib/i18n'
import type { Employee } from '@/types'

const nameIn = (source: readonly { id: string; name: string }[], id: string) =>
  source.find((entry) => entry.id === id)?.name ?? id

const positionLabel = (position: string) => POSITION_LABELS[position as keyof typeof POSITION_LABELS] ?? position

/**
 * RBAC.md §8 — a department head's own employees at their own outlet, plus the
 * departments and outlets ticked for their role in Settings. Work details and phone only: national ID, tax,
 * family and address fields stay on HR's profile page, so rows don't link there.
 */
export function MyTeamPage() {
  useLang()
  const scope = useEmployeeScope()
  const [employees, setEmployees] = useState<Employee[] | null>(null)
  const [search, setSearch] = useState('')
  const [outletFilter, setOutletFilter] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(
    () =>
      employeeService.subscribeToEmployeesInScope(
        scope,
        (rows) => setEmployees(rows.filter((employee) => employee.status === 'active')),
        fail,
      ),
    [scope, attempt, fail],
  )

  const outletIds = useMemo(() => [...new Set((employees ?? []).map((e) => e.outletId))].sort(), [employees])
  const departmentIds = useMemo(
    () => scope?.departmentIds ?? [...new Set((employees ?? []).map((e) => e.departmentId))].sort(),
    [scope, employees],
  )

  const term = search.trim().toLowerCase()
  const filtered = (employees ?? []).filter(
    (employee) =>
      (!outletFilter || employee.outletId === outletFilter) &&
      (!departmentFilter || employee.departmentId === departmentFilter) &&
      [employee.fullName, employee.employeeNumber, positionLabel(employee.position)].join(' ').toLowerCase().includes(term),
  )

  function clearFilters() {
    setSearch('')
    setOutletFilter('')
    setDepartmentFilter('')
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('My Team')}</h1>
        <p className="text-sm text-muted-foreground">
          <LoadedCount ready={employees !== null} failure={failure}>
            {tx('{filteredCount} of {employeesCount} active employees in {departments}', {
              filteredCount: filtered.length,
              employeesCount: employees?.length,
              departments: departmentIds.map((id) => nameIn(DEPARTMENTS, id)).join(', '),
            })}
          </LoadedCount>
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tx('Search name, number, position…')}
          aria-label={tx('Search employees')}
        />
        <Select value={outletFilter} onChange={(e) => setOutletFilter(e.target.value)} aria-label={tx('Filter by outlet')}>
          <option value="">{tx('All outlets')}</option>
          {outletIds.map((id) => (
            <option key={id} value={id}>
              {nameIn(OUTLETS, id)}
            </option>
          ))}
        </Select>
        {departmentIds.length > 1 && (
          <Select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label={tx('Filter by department')}
          >
            <option value="">{tx('All departments')}</option>
            {departmentIds.map((id) => (
              <option key={id} value={id}>
                {nameIn(DEPARTMENTS, id)}
              </option>
            ))}
          </Select>
        )}
      </div>

      {failure ? (
        <LoadError failure={failure} onRetry={retry} />
      ) : employees === null ? (
        <ListSkeleton avatar />
      ) : employees.length === 0 ? (
        <EmptyState
          title={tx('No active employees in this department')}
          description={tx('Ask HR to check the department on your account and on the employee records.')}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={tx('No employees match these filters')}
          description={tx('Try clearing the search or widening the filters.')}
          action={
            <Button variant="secondary" onClick={clearFilters}>
              {tx('Clear filters')}
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((employee) => (
            <Card key={employee.id}>
              <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 sm:flex-nowrap">
                <Avatar name={employee.fullName} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-foreground">{employee.fullName}</p>
                    <span className="text-xs text-muted-foreground">{employee.employeeNumber}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {positionLabel(employee.position)} &middot; {EMPLOYMENT_STATUS_LABELS[employee.employmentStatus]} &middot;{' '}
                    {nameIn(OUTLETS, employee.outletId)}
                    {departmentIds.length > 1 && <> &middot; {nameIn(DEPARTMENTS, employee.departmentId)}</>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {tx('Joined {date}', { date: formatIsoDate(employee.joinDate) })}
                    {employee.phone && (
                      <>
                        {' '}&middot;{' '}
                        <a href={`tel:${employee.phone}`} className="text-primary">
                          {employee.phone}
                        </a>
                      </>
                    )}
                  </p>
                </div>
                <div className="flex w-full flex-wrap gap-1.5 empty:hidden sm:w-auto sm:shrink-0 sm:justify-end">
                  {isProbationEndingSoon(employee) && <Badge variant="warning">{tx('Probation ending')}</Badge>}
                  {isContractExpiringSoon(employee) && <Badge variant="error">{tx('Contract expiring')}</Badge>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
