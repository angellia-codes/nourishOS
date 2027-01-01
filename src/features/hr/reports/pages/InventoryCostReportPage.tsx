import { useEffect, useMemo, useState } from 'react'
import { useLoadState } from '@/hooks'
import { Button, Select } from '@/components/ui'
import {
  BarDiagram,
  EmptyState,
  LoadError,
  ReportTable,
  type ReportTableColumn,
  TableSkeleton,
} from '@/components/shared'
import { OUTLETS, DEPARTMENTS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/utils'
import { INVENTORY_CATEGORY_LABELS } from '@/features/hr/inventory/inventoryFormat'
import * as inventoryService from '@/features/hr/inventory/inventoryService'
import { EmployeeCostView } from '../components/EmployeeCostView'
import { buildInventoryCostRows, type InventoryCostRow } from '../utils/inventoryCost'
import type { InventoryItem, MovementType, StockMovement } from '@/types'

const MOVEMENT_TYPE_OPTIONS: { value: MovementType | ''; label: string }[] = [
  { value: 'issue', get label() { return tx('Issued') } },
  { value: 'receive', get label() { return tx('Received') } },
  { value: '', get label() { return tx('All') } },
]

type View = 'item' | 'employee'

type RankBy = 'item' | 'department' | 'outlet'

const COLUMNS: ReportTableColumn<InventoryCostRow>[] = [
  { get header() { return tx('Outlet') }, value: (r) => r.outletName },
  { get header() { return tx('Department') }, value: (r) => r.departmentName },
  { get header() { return tx('Item') }, value: (r) => r.itemName },
  { get header() { return tx('Category') }, value: (r) => INVENTORY_CATEGORY_LABELS[r.category] ?? r.category },
  { get header() { return tx('Month') }, value: (r) => r.periodMonth },
  { get header() { return tx('Qty') }, value: (r) => String(r.quantity), align: 'right' },
  { get header() { return tx('Total Cost') }, value: (r) => formatCurrency(r.totalCost), align: 'right' },
]

/** Uniform/asset cost by outlet, department, item and month — supersedes the old outlet-only, receive-only Manning Cost report. */
export function InventoryCostReportPage() {
  const lang = useLang()
  const [movements, setMovements] = useState<StockMovement[] | null>(null)
  const [items, setItems] = useState<InventoryItem[] | null>(null)
  const [view, setView] = useState<View>('item')
  const [movementType, setMovementType] = useState<MovementType | ''>('issue')
  const [outletId, setOutletId] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [itemId, setItemId] = useState('')
  const [periodMonth, setPeriodMonth] = useState('')
  const [rankBy, setRankBy] = useState<RankBy>('item')
  const { failure, attempt, fail, retry } = useLoadState()

  // The ledger's read rule is role-scoped, so this is denied outright for any
  // role outside HR/GM/Director — surface that instead of rendering a report
  // full of zeroes that looks like "no spend this period".
  useEffect(
    () =>
      inventoryService.subscribeToAllStockMovements(setMovements, fail),
    [attempt, fail],
  )
  useEffect(() => inventoryService.subscribeToInventoryItems(setItems, fail), [attempt, fail])

  const rows = useMemo(() => {
    if (!movements || !items) return []
    return buildInventoryCostRows(movements, items, {
      movementType: movementType || undefined,
      outletId: outletId || undefined,
      departmentId: departmentId || undefined,
      itemId: itemId || undefined,
      periodMonth: periodMonth || undefined,
    })
  }, [movements, items, movementType, outletId, departmentId, itemId, periodMonth, lang])

  const chartItems = useMemo(() => {
    const totals = new Map<string, number>()
    for (const row of rows) {
      const label = rankBy === 'item' ? row.itemName : rankBy === 'department' ? row.departmentName : row.outletName
      totals.set(label, (totals.get(label) ?? 0) + row.totalCost)
    }
    return Array.from(totals.entries()).map(([label, value]) => ({ label, value }))
  }, [rows, rankBy, lang])

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('Inventory Cost Report')}</h1>
        <p className="text-sm text-muted-foreground">{tx('Uniform and asset cost by outlet, department, item, month or employee.')}</p>
      </div>

      <div role="group" aria-label={tx('View report')} className="flex gap-2">
        <Button size="sm" variant={view === 'item' ? 'primary' : 'secondary'} aria-pressed={view === 'item'} onClick={() => setView('item')}>
          {tx('By Item')}
        </Button>
        <Button
          size="sm"
          variant={view === 'employee' ? 'primary' : 'secondary'}
          aria-pressed={view === 'employee'}
          onClick={() => setView('employee')}
        >
          {tx('By Employee')}
        </Button>
      </div>

      <div className={cn('grid grid-cols-2 gap-2', view === 'item' ? 'sm:grid-cols-5' : 'sm:grid-cols-4')}>
        {view === 'item' && (
          <Select value={movementType} onChange={(e) => setMovementType(e.target.value as MovementType | '')} aria-label={tx('Movement type')}>
            {MOVEMENT_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        )}
        <Select value={outletId} onChange={(e) => setOutletId(e.target.value)} aria-label={tx('Filter by outlet')}>
          <option value="">{tx('All outlets')}</option>
          {OUTLETS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </Select>
        <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} aria-label={tx('Filter by department')}>
          <option value="">{tx('All departments')}</option>
          {DEPARTMENTS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
        <Select value={itemId} onChange={(e) => setItemId(e.target.value)} aria-label={tx('Filter by item')}>
          <option value="">{tx('All items')}</option>
          {(items ?? []).map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </Select>
        <input
          type="month"
          value={periodMonth}
          onChange={(e) => setPeriodMonth(e.target.value)}
          aria-label={tx('Filter by month')}
          className="h-12 rounded-md border border-border bg-sunken px-3 text-sm text-foreground"
        />
      </div>

      {view === 'employee' ? (
        <EmployeeCostView
          movements={movements}
          items={items}
          filters={{ outletId, departmentId, itemId, periodMonth }}
          failure={failure}
          onRetry={retry}
        />
      ) : failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText={tx("Your role can't read the stock movement ledger, so cost can't be reported. Ask HR if you think that's wrong.")}
        />
      ) : movements === null || items === null ? (
        <TableSkeleton columns={6} />
      ) : rows.length === 0 ? (
        <EmptyState title={tx('No movements match these filters')} description={tx('Try another month, or widen the outlet and department.')} />
      ) : (
        <>
          <ReportTable
            columns={COLUMNS}
            rows={rows}
            rowKey={(r) => `${r.outletId}::${r.departmentId}::${r.itemId}::${r.periodMonth}`}
          />

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-base font-medium text-foreground">{tx('Highest to Lowest')}</h2>
              <Select value={rankBy} onChange={(e) => setRankBy(e.target.value as RankBy)} aria-label={tx('Rank by')} className="w-40">
                <option value="item">{tx('By Item')}</option>
                <option value="department">{tx('By Department')}</option>
                <option value="outlet">{tx('By Outlet')}</option>
              </Select>
            </div>
            <BarDiagram items={chartItems} valueFormatter={formatCurrency} />
          </div>
        </>
      )}
    </div>
  )
}
