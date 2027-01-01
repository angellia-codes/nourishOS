import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Button, Input } from '@/components/ui'
import {
  BarDiagram,
  EmptyState,
  LoadError,
  ReportTable,
  type ReportTableColumn,
  TableSkeleton,
} from '@/components/shared'
import { DEPARTMENTS } from '@/constants'
import { useLoadState, type LoadFailure } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { formatCurrency, formatDate } from '@/utils'
import { locationName } from '@/features/hr/inventory/inventoryFormat'
import { subscribeToEmployees } from '@/features/hr/services/employeeService'
import { buildEmployeeCostRows, type EmployeeCostFilters, type EmployeeCostRow } from '../utils/employeeInventoryCost'
import type { Employee, InventoryItem, StockMovement } from '@/types'

interface EmployeeCostViewProps {
  movements: StockMovement[] | null
  items: InventoryItem[] | null
  filters: EmployeeCostFilters
  /** The page's own ledger read; the roster read is handled here. */
  failure: LoadFailure | null
  onRetry: () => void
}

function departmentName(id: string | null): string {
  return DEPARTMENTS.find((d) => d.id === id)?.name ?? id ?? '—'
}

/** Inventory Cost Report, by employee: what each person was issued and its cost, then the items behind one total. */
export function EmployeeCostView({ movements, items, filters, failure, onRetry }: EmployeeCostViewProps) {
  useLang()
  const [employees, setEmployees] = useState<Employee[] | null>(null)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const { failure: rosterFailure, attempt, fail, retry } = useLoadState()

  useEffect(() => subscribeToEmployees(setEmployees, fail), [attempt, fail])

  const { outletId, departmentId, itemId, periodMonth } = filters
  const rows = useMemo(
    () =>
      movements && employees
        ? buildEmployeeCostRows(movements, employees, { search, outletId, departmentId, itemId, periodMonth })
        : [],
    [movements, employees, search, outletId, departmentId, itemId, periodMonth],
  )
  const selected = rows.find((row) => row.employeeId === selectedId)

  const itemNames = useMemo(() => new Map((items ?? []).map((item) => [item.id, item.name])), [items])

  const employeeColumns: ReportTableColumn<EmployeeCostRow>[] = [
    {
      header: tx('Employee'),
      value: (r) => (
        <button
          type="button"
          onClick={() => setSelectedId(r.employeeId)}
          className="-my-2.5 min-h-12 text-left font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-primary"
        >
          {r.employeeName}
        </button>
      ),
    },
    { header: tx('Qty'), value: (r) => String(r.quantity), align: 'right' },
    { header: tx('Total Cost'), value: (r) => formatCurrency(r.totalCost), align: 'right' },
    { header: tx('Outlet'), value: (r) => (r.outletId ? locationName(r.outletId) : '—') },
    { header: tx('Department'), value: (r) => departmentName(r.departmentId) },
  ]

  const issueColumns: ReportTableColumn<StockMovement>[] = [
    { header: tx('Date'), value: (m) => formatDate(m.createdAt) },
    { header: tx('Item'), value: (m) => itemNames.get(m.itemId) ?? m.itemId },
    { header: tx('Size'), value: (m) => m.sizeVariant ?? '—' },
    { header: tx('Qty'), value: (m) => String(Math.abs(m.quantityDelta)), align: 'right' },
    { header: tx('Unit Cost'), value: (m) => formatCurrency(m.unitCost), align: 'right' },
    { header: tx('Total Cost'), value: (m) => formatCurrency(Math.abs(m.totalCost)), align: 'right' },
  ]

  if (failure) {
    return (
      <LoadError
        failure={failure}
        onRetry={onRetry}
        deniedText={tx("Your role can't read the stock movement ledger, so cost can't be reported. Ask HR if you think that's wrong.")}
      />
    )
  }
  if (rosterFailure) return <LoadError failure={rosterFailure} onRetry={retry} />

  if (selected) {
    return (
      <div className="flex flex-col gap-3">
        <Button variant="secondary" className="self-start" onClick={() => setSelectedId(null)}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {tx('All employees')}
        </Button>
        <div>
          <h2 className="text-base font-medium text-foreground">{selected.employeeName}</h2>
          <p className="text-sm text-muted-foreground">
            {tx('{count} items issued, {cost} in total', {
              count: selected.quantity,
              cost: formatCurrency(selected.totalCost),
            })}
          </p>
        </div>
        <ReportTable columns={issueColumns} rows={selected.issues} rowKey={(m) => m.id} />
      </div>
    )
  }

  const loading = movements === null || items === null || employees === null

  return (
    <div className="flex flex-col gap-4">
      <Input
        type="search"
        aria-label={tx('Search by employee name')}
        placeholder={tx('Search by employee name')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {loading ? (
        <TableSkeleton columns={5} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={tx('No employees match these filters')}
          description={tx('Nothing was issued to an employee for this name, outlet, department, item or month.')}
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {tx('{employees} employees, {count} items issued, {cost} in total. Tap a name to see the items.', {
              employees: rows.length,
              count: rows.reduce((sum, r) => sum + r.quantity, 0),
              cost: formatCurrency(rows.reduce((sum, r) => sum + r.totalCost, 0)),
            })}
          </p>
          <ReportTable columns={employeeColumns} rows={rows} rowKey={(r) => r.employeeId} />
          <div>
            <h2 className="mb-2 text-base font-medium text-foreground">{tx('Highest to Lowest')}</h2>
            <BarDiagram
              items={rows.map((r) => ({ label: r.employeeName, value: r.totalCost }))}
              valueFormatter={formatCurrency}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {tx('Counts what was issued. Returned items are not deducted, because a return does not record who gave it back.')}
          </p>
        </>
      )}
    </div>
  )
}
