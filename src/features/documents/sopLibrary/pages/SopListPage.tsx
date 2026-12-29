import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink, Plus, Settings2 } from 'lucide-react'
import { Button, Card, CardContent, Select } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadedCount, LoadError } from '@/components/shared'
import { DEPARTMENTS, ROLES } from '@/constants'
import { useLoadState, useRole } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import * as sopService from '../sopService'
import type { Sop } from '@/types'

const DEPARTMENT_NAMES: Record<string, string> = Object.fromEntries(
  DEPARTMENTS.map((department) => [department.id, department.name]),
)

/**
 * The SOP Library — documents.md §6, browse by department. Content is curated
 * by hand by the super admin, so the day-one state is an empty list.
 *
 * Read access is decided by firestore.rules against systemSettings/sopAccess,
 * so a role that isn't on the allowlist surfaces here as a subscription error —
 * that is the real denial, not a client-side check.
 */
export function SopListPage() {
  useLang()
  const navigate = useNavigate()
  const { isRole } = useRole()
  const isSuperAdmin = isRole(ROLES.SUPER_ADMIN)

  const [rows, setRows] = useState<Sop[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()
  const [departmentFilter, setDepartmentFilter] = useState('all')

  useEffect(() => {
    return sopService.subscribeToSops(
      setRows,
      fail,
    )
  }, [attempt, fail])

  const visible = useMemo(
    () => (rows ?? []).filter((row) => departmentFilter === 'all' || row.departmentId === departmentFilter),
    [rows, departmentFilter],
  )

  /** Department id → its rows, in the order the query already returned them. */
  const grouped = useMemo(() => {
    const groups = new Map<string, Sop[]>()
    for (const row of visible) {
      const existing = groups.get(row.departmentId)
      if (existing) existing.push(row)
      else groups.set(row.departmentId, [row])
    }
    return [...groups.entries()]
  }, [visible])

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('SOP Library')}</h1>
          <p className="text-sm text-muted-foreground">
            <LoadedCount ready={rows !== null} failure={failure}>
              {tx('{rowsCount} SOP{s} across {size} department(s)', { rowsCount: rows?.length, s: rows?.length === 1 ? '' : 's', size: new Set(rows?.map((row) => row.departmentId)).size })}
            </LoadedCount>
          </p>
        </div>
        {isSuperAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => navigate('/documents/sop-library/access')}>
              <Settings2 className="mr-1 h-4 w-4" aria-hidden="true" />
              {tx('Module Access')}
            </Button>
            <Button onClick={() => navigate('/documents/sop-library/new')}>
              <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
              {tx('Add SOP')}
            </Button>
          </div>
        )}
      </div>

      {/* The chevron is positioned against the Select's own wrapper, so constrain
          the width from outside rather than via className on the select itself. */}
      <div className="sm:max-w-xs">
        <Select
          aria-label={tx('Filter by department')}
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
        >
          <option value="all">{tx('All departments')}</option>
          {DEPARTMENTS.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </Select>
      </div>

      {failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText={tx("Your role isn't on the access list for the SOP library. Ask a super admin to add it.")}
        />
      ) : rows === null ? (
        <ListSkeleton />
      ) : grouped.length === 0 ? (
        <EmptyState
          title={rows.length === 0 ? tx('No SOPs yet') : tx('No SOPs for this department')}
          description={
            rows.length === 0
              ? isSuperAdmin
                ? tx('Add the first one — pick a department, give it a number and topic, then paste its Drive link.')
                : tx('A super admin has not added any SOPs yet.')
              : tx('Show every department to see the rest.')
          }
          action={
            rows.length > 0 ? (
              <Button variant="secondary" onClick={() => setDepartmentFilter('all')}>
                {tx('Show all departments')}
              </Button>
            ) : isSuperAdmin ? (
              <Button variant="secondary" onClick={() => navigate('/documents/sop-library/new')}>
                {tx('Add an SOP')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        grouped.map(([departmentId, departmentRows]) => (
          <section key={departmentId} className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {DEPARTMENT_NAMES[departmentId] ?? departmentId}
            </h2>
            {departmentRows.map((row) => (
              <Card key={row.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-muted-foreground">{row.sopNumber}</p>
                    <p className="truncate font-medium text-foreground">{row.topic}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {/* noopener/noreferrer: the link points at an external host the super admin typed. */}
                    <a href={row.driveUrl} target="_blank" rel="noopener noreferrer">
                      <Button variant="secondary" type="button">
                        <ExternalLink className="mr-1 h-4 w-4" aria-hidden="true" />
                        {tx('Open in Drive')}
                      </Button>
                    </a>
                    {isSuperAdmin && (
                      <Button variant="secondary" onClick={() => navigate(`/documents/sop-library/${row.id}/edit`)}>
                        {tx('Edit')}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </section>
        ))
      )}
    </div>
  )
}
