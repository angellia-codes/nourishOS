import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Receipt } from 'lucide-react'
import { Button, Card, CardContent, Select, StatusPill } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadedCount, LoadError } from '@/components/shared'
import { CROSS_OUTLET_ROLES, ROLES } from '@/constants'
import { useAuth, useLoadState } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { formatDate } from '@/utils'
import * as expenseService from '../expenseService'
import {
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_STATUS_ICON,
  EXPENSE_STATUS_LABELS,
  EXPENSE_STATUS_TONE,
  PAYMENT_CATEGORY_LABELS,
  formatIdr,
} from '../expenseFormat'
import type { ExpenseRequest } from '@/types'

/**
 * expense-request.md §7's view column. Finance and elevated roles read every
 * request; everyone else reads their own — two different branches of the
 * firestore.rules read, so two different queries rather than one broad query
 * filtered client-side.
 */
export function ExpenseListPage() {
  useLang()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const uid = user?.uid ?? null

  const seesAll = profile
    ? profile.roleId === ROLES.FINANCE || (CROSS_OUTLET_ROLES as readonly string[]).includes(profile.roleId)
    : false

  const [rows, setRows] = useState<ExpenseRequest[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState(profile?.roleId)
  const [statusFilter, setStatusFilter] = useState('all')

  useEffect(() => {
    if (!uid || !profile) return
    return expenseService.subscribeToExpenseRequests(
      seesAll ? null : uid,
      setRows,
      fail,
    )
  }, [uid, profile, seesAll, attempt, fail])

  const visible = useMemo(
    () => (rows ?? []).filter((row) => statusFilter === 'all' || row.status === statusFilter),
    [rows, statusFilter],
  )

  const outstanding = useMemo(
    () =>
      (rows ?? [])
        .filter((row) => row.status === 'pendingApproval' || row.status === 'approved')
        .reduce((sum, row) => sum + row.totalAmount, 0),
    [rows],
  )

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Expense Requests')}</h1>
          <p className="text-sm text-muted-foreground">
            <LoadedCount ready={rows !== null} failure={failure}>
              {tx('{value} · {outstanding} awaiting approval or payment', { value: seesAll ? tx('All outlets') : tx('Your requests'), outstanding: formatIdr(outstanding) })}
            </LoadedCount>
          </p>
        </div>
        <Button onClick={() => navigate('/finance/expenses/new')}>
          <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
          {tx('New Request')}
        </Button>
      </div>

      <div className="sm:max-w-xs">
        <Select aria-label={tx('Filter by status')} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">{tx('All statuses')}</option>
          {Object.entries(EXPENSE_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      {failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText={tx("Your account can't read this register. Ask a super admin to check your role.")}
        />
      ) : rows === null ? (
        <ListSkeleton />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-8 w-8" aria-hidden="true" />}
          title={rows.length === 0 ? tx('No expense requests yet') : tx('Nothing with that status')}
          description={
            rows.length === 0
              ? tx('Create one, attach the receipt, then submit it for approval.')
              : tx('Show every status to see the rest.')
          }
          action={
            rows.length > 0 ? (
              <Button variant="secondary" onClick={() => setStatusFilter('all')}>
                {tx('Show all statuses')}
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => navigate('/finance/expenses/new')}>
                {tx('Create a request')}
              </Button>
            )
          }
        />
      ) : (
        <div className="flex flex-col gap-2">
          {visible.map((row) => (
            <Card key={row.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <button
                  type="button"
                  onClick={() => navigate(`/finance/expenses/${row.id}`)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="font-mono text-xs text-muted-foreground">{row.requestNumber ?? tx('Unsubmitted draft')}</p>
                  <p className="truncate font-medium text-foreground">{row.purpose}</p>
                  <p className="text-xs text-muted-foreground">
                    {EXPENSE_CATEGORY_LABELS[row.category]} · {PAYMENT_CATEGORY_LABELS[row.paymentCategory]} ·{' '}
                    {formatDate(row.expenseDate)}
                  </p>
                </button>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="font-mono text-sm font-medium tabular-nums text-foreground">
                    {formatIdr(row.totalAmount)}
                  </span>
                  <StatusPill
                    tone={EXPENSE_STATUS_TONE[row.status]}
                    icon={EXPENSE_STATUS_ICON[row.status]}
                    label={EXPENSE_STATUS_LABELS[row.status]}
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
