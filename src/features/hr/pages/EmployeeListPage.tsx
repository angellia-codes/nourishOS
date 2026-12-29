import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLoadState } from '@/hooks'
import { Download, Plus, Search, Upload } from 'lucide-react'
import { Avatar, Badge, Button, Card, CardContent, Input, Select } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadedCount, LoadError, PermissionGuard } from '@/components/shared'
import { PERMISSIONS } from '@/constants'
import { EMPLOYMENT_STATUS_LABELS, RELIGION, RELIGION_LABELS } from '@/constants/hr'
import { POSITION_LABELS } from '@/constants/positions'
import * as employeeService from '@/features/hr/services/employeeService'
import { exportEmployeesToCsv } from '@/features/hr/utils/employeeExport'
import { isContractExpiringSoon, isProbationEndingSoon } from '@/features/hr/utils/employeeIndicators'
import { EMPLOYEE_SORT_FIELDS, EMPLOYEE_SORT_LABELS, sortEmployees, type EmployeeSortField } from '@/features/hr/utils/employeeSort'
import { tx, useLang, txKey } from '@/lib/i18n'
import type { Employee } from '@/types'

type ActiveFilter = 'active' | 'inactive' | 'all'

const MONTH_NAMES = [
  txKey('January'), txKey('February'), txKey('March'), txKey('April'), txKey('May'), txKey('June'),
  txKey('July'), txKey('August'), txKey('September'), txKey('October'), txKey('November'), txKey('December'),
]

/** position is a PositionId (POSITIONS.md §3 catalog) going forward; legacy free-text values fall back to themselves. */
function positionLabel(position: string): string {
  return POSITION_LABELS[position as keyof typeof POSITION_LABELS] ?? position
}

/**
 * Employee Database list — HR.md §5, HR_OPERATIONS.md §9.1. Search and
 * filters are cumulative and run client-side over one live subscription
 * (E01-US02: results update as you type, no reload).
 */
export function EmployeeListPage() {
  useLang()
  const navigate = useNavigate()
  const [employees, setEmployees] = useState<Employee[] | null>(null)
  const [search, setSearch] = useState('')
  const [outletFilter, setOutletFilter] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<ActiveFilter>('active')
  const [birthMonthFilter, setBirthMonthFilter] = useState('')
  const [religionFilter, setReligionFilter] = useState('')
  const [sortField, setSortField] = useState<EmployeeSortField>(EMPLOYEE_SORT_FIELDS.NAME)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    return employeeService.subscribeToEmployees(setEmployees, fail)
  }, [attempt, fail])

  const outletIds = useMemo(
    () => Array.from(new Set((employees ?? []).map((e) => e.outletId))).sort(),
    [employees],
  )
  const departmentIds = useMemo(
    () => Array.from(new Set((employees ?? []).map((e) => e.departmentId))).sort(),
    [employees],
  )

  const filtered = useMemo(() => {
    if (!employees) return []
    const term = search.trim().toLowerCase()
    const matches = employees.filter((employee) => {
      if (statusFilter !== 'all' && employee.status !== statusFilter) return false
      if (outletFilter && employee.outletId !== outletFilter) return false
      if (departmentFilter && employee.departmentId !== departmentFilter) return false
      if (birthMonthFilter && String(new Date(employee.birthDate).getMonth()) !== birthMonthFilter) return false
      if (religionFilter && employee.religion !== religionFilter) return false
      if (term.length >= 2) {
        const haystack = [employee.fullName, employee.employeeNumber, positionLabel(employee.position)].join(' ').toLowerCase()
        if (!haystack.includes(term)) return false
      }
      return true
    })
    return sortEmployees(matches, sortField)
  }, [employees, search, outletFilter, departmentFilter, birthMonthFilter, religionFilter, statusFilter, sortField])

  /** Back to every record, inactive included: "active" is itself a filter that can hide the match. */
  function clearFilters() {
    setSearch('')
    setOutletFilter('')
    setDepartmentFilter('')
    setStatusFilter('all')
    setBirthMonthFilter('')
    setReligionFilter('')
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Employees')}</h1>
          <p className="text-sm text-muted-foreground">
            <LoadedCount ready={employees !== null} failure={failure}>
              {tx('{filteredCount} of {employeesCount} records', { filteredCount: filtered.length, employeesCount: employees?.length })}
            </LoadedCount>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PermissionGuard permission={PERMISSIONS.EMPLOYEES_EXPORT}>
            <Button
              variant="secondary"
              disabled={employees === null}
              onClick={() => exportEmployeesToCsv(filtered, 'employees.csv')}
            >
              <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tx('Export')}
            </Button>
          </PermissionGuard>
          <PermissionGuard permission={PERMISSIONS.EMPLOYEES_CREATE}>
            <Button variant="secondary" onClick={() => navigate('/hr/employees/import')}>
              <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tx('Import')}
            </Button>
          </PermissionGuard>
          <PermissionGuard permission={PERMISSIONS.EMPLOYEES_CREATE}>
            <Button onClick={() => navigate('/hr/employees/new')}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tx('Add Employee')}
            </Button>
          </PermissionGuard>
        </div>
      </div>

      {/* Filters — cumulative (E01-US02) */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tx('Search name, number, position…')}
            className="pl-9"
            aria-label={tx('Search employees')}
          />
        </div>
        <Select value={outletFilter} onChange={(e) => setOutletFilter(e.target.value)} aria-label={tx('Filter by outlet')}>
          <option value="">{tx('All outlets')}</option>
          {outletIds.map((id) => (
            <option key={id} value={id}>
              {id}
            </option>
          ))}
        </Select>
        <Select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          aria-label={tx('Filter by department')}
        >
          <option value="">{tx('All departments')}</option>
          {departmentIds.map((id) => (
            <option key={id} value={id}>
              {id}
            </option>
          ))}
        </Select>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as ActiveFilter)}
          aria-label={tx('Filter by status')}
        >
          <option value="active">{tx('Active')}</option>
          <option value="inactive">{tx('Inactive')}</option>
          <option value="all">{tx('All statuses')}</option>
        </Select>
        <Select value={birthMonthFilter} onChange={(e) => setBirthMonthFilter(e.target.value)} aria-label={tx('Filter by birth month')}>
          <option value="">{tx('All birth months')}</option>
          {MONTH_NAMES.map((name, index) => (
            <option key={name} value={String(index)}>
              {tx(name)}
            </option>
          ))}
        </Select>
        <Select value={religionFilter} onChange={(e) => setReligionFilter(e.target.value)} aria-label={tx('Filter by religion')}>
          <option value="">{tx('All religions')}</option>
          {Object.values(RELIGION).map((religion) => (
            <option key={religion} value={religion}>
              {RELIGION_LABELS[religion]}
            </option>
          ))}
        </Select>
        <Select
          value={sortField}
          onChange={(e) => setSortField(e.target.value as EmployeeSortField)}
          aria-label={tx('Sort employees')}
        >
          {Object.values(EMPLOYEE_SORT_FIELDS).map((field) => (
            <option key={field} value={field}>
              {tx('Sort: {field}', { field: EMPLOYEE_SORT_LABELS[field] })}
            </option>
          ))}
        </Select>
      </div>

      {failure ? (
        <LoadError failure={failure} onRetry={retry} />
      ) : employees === null ? (
        <ListSkeleton avatar />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={employees.length === 0 ? tx('No employees yet') : tx('No employees match these filters')}
          description={
            employees.length === 0
              ? tx('Add the first employee record to start the database.')
              : tx('Try clearing the search or widening the filters.')
          }
          action={
            employees.length === 0 ? (
              <PermissionGuard permission={PERMISSIONS.EMPLOYEES_CREATE}>
                <Button variant="secondary" onClick={() => navigate('/hr/employees/new')}>
                  {tx('Add an employee')}
                </Button>
              </PermissionGuard>
            ) : (
              <Button variant="secondary" onClick={clearFilters}>
                {tx('Clear filters')}
              </Button>
            )
          }
        />
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((employee) => (
            <Link key={employee.id} to={`/hr/employees/${employee.id}`}>
              <Card className="cursor-pointer transition-colors duration-150 hover:border-primary/40">
                <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 sm:flex-nowrap">
                  <Avatar name={employee.fullName} />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-foreground">{employee.fullName}</p>
                      <span className="text-xs text-muted-foreground">{employee.employeeNumber}</span>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {positionLabel(employee.position)} &middot; {EMPLOYMENT_STATUS_LABELS[employee.employmentStatus]} &middot;{' '}
                      {employee.outletId}
                    </p>
                  </div>

                  <div className="flex w-full flex-wrap items-center gap-1.5 empty:hidden sm:w-auto sm:shrink-0 sm:justify-end">
                    {employee.status === 'inactive' && <Badge variant="neutral">{tx('Inactive')}</Badge>}
                    {isProbationEndingSoon(employee) && <Badge variant="warning">{tx('Probation ending')}</Badge>}
                    {isContractExpiringSoon(employee) && <Badge variant="error">{tx('Contract expiring')}</Badge>}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
