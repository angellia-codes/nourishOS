import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLoadState } from '@/hooks'
import { Boxes, Plus } from 'lucide-react'
import { Badge, Button, Card, CardContent, Input } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadError, PermissionGuard } from '@/components/shared'
import { PERMISSIONS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import * as inventoryService from '../inventoryService'
import { INVENTORY_CATEGORY_LABELS, formatIdr } from '../inventoryFormat'
import type { InventoryItem, StockLevel } from '@/types'

/** hr.md §12 — the HR Inventory catalog: uniforms and simple assets as a stock ledger. */
export function InventoryItemListPage() {
  useLang()
  const navigate = useNavigate()

  const [items, setItems] = useState<InventoryItem[] | null>(null)
  const [levels, setLevels] = useState<StockLevel[] | null>(null)
  const [search, setSearch] = useState('')
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => inventoryService.subscribeToInventoryItems(setItems, fail), [attempt, fail])
  useEffect(() => inventoryService.subscribeToAllStockLevels(setLevels, fail), [attempt, fail])

  const onHandByItem = useMemo(() => {
    const totals: Record<string, number> = {}
    for (const level of levels ?? []) {
      totals[level.itemId] = (totals[level.itemId] ?? 0) + level.quantityOnHand
    }
    return totals
  }, [levels])

  const active = (items ?? []).filter((item) => !item.isArchived)
  const needle = search.trim().toLowerCase()
  const visible = active.filter(
    (item) =>
      item.name.toLowerCase().includes(needle) || INVENTORY_CATEGORY_LABELS[item.category].toLowerCase().includes(needle),
  )

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Inventory')}</h1>
          <p className="text-sm text-muted-foreground">{tx('Uniform and asset stock, movements and cost.')}</p>
        </div>
        <PermissionGuard permission={PERMISSIONS.HR_INVENTORY_MANAGE}>
          <Button onClick={() => navigate('/hr/inventory/new')}>
            <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
            {tx('New Item')}
          </Button>
        </PermissionGuard>
      </div>

      <Input
        type="search"
        aria-label={tx('Search by item name or category')}
        placeholder={tx('Search by item name or category')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      {failure ? (
        <LoadError failure={failure} onRetry={retry} />
      ) : items === null || levels === null ? (
        <ListSkeleton />
      ) : active.length === 0 ? (
        <EmptyState
          icon={<Boxes className="h-8 w-8" aria-hidden="true" />}
          title={tx('No items yet')}
          description={tx('Add a uniform or asset to start tracking its stock.')}
          action={
            <PermissionGuard permission={PERMISSIONS.HR_INVENTORY_MANAGE}>
              <Button variant="secondary" onClick={() => navigate('/hr/inventory/new')}>
                {tx('Add an item')}
              </Button>
            </PermissionGuard>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          title={tx('No items match')}
          description={tx('Check the spelling, or clear the search to see every item.')}
          action={
            <Button variant="secondary" onClick={() => setSearch('')}>
              {tx('Clear search')}
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-2">
          {visible.map((item) => (
            <Card key={item.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <button
                  type="button"
                  onClick={() => navigate(`/hr/inventory/${item.id}`)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate font-medium text-foreground">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {tx('{category} · {unitCost} each', { category: INVENTORY_CATEGORY_LABELS[item.category], unitCost: formatIdr(item.unitCost) })}
                  </p>
                </button>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="font-mono text-sm font-medium tabular-nums text-foreground">
                    {tx('{id} on hand', { id: onHandByItem[item.id] ?? 0 })}
                  </span>
                  <Badge variant="neutral">{item.hasSizes ? tx('{sizesCount} sizes', { sizesCount: item.sizes.length }) : tx('No sizes')}</Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
