import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRightLeft, Lock, Pencil, PackageMinus, PackagePlus, SquarePen } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  StatusPill,
  Timeline,
  TimelineItem,
} from '@/components/ui'
import { DetailSkeleton, EmptyState, LoadError, PermissionGuard } from '@/components/shared'
import { COLLECTIONS, PERMISSIONS } from '@/constants'
import { toLoadFailure, useFirestoreDoc } from '@/hooks'
import { tx, useLang, txServer } from '@/lib/i18n'
import { formatDateTime } from '@/utils'
import * as inventoryService from '../inventoryService'
import {
  INVENTORY_CATEGORY_LABELS,
  MOVEMENT_TYPE_ICON,
  MOVEMENT_TYPE_LABELS,
  MOVEMENT_TYPE_TONE,
  formatIdr,
  formatIssuedTo,
  formatMovementCost,
  locationName,
} from '../inventoryFormat'
import type { InventoryItem, StockLevel, StockMovement } from '@/types'

/** Item info, stock levels by outlet/size, and the movement ledger. Voided entries stay listed, struck through, with their stock effect already reversed. */
export function InventoryItemDetailPage() {
  useLang()
  const navigate = useNavigate()
  const { itemId } = useParams<{ itemId: string }>()

  const { data: item, loading, error, retry } = useFirestoreDoc<InventoryItem>(COLLECTIONS.HR_INVENTORY_ITEMS, itemId)
  const [levels, setLevels] = useState<StockLevel[]>([])
  const [movements, setMovements] = useState<StockMovement[]>([])

  const [movementsDenied, setMovementsDenied] = useState(false)

  useEffect(() => {
    if (!itemId) return
    return inventoryService.subscribeToStockLevels(itemId, setLevels)
  }, [itemId])

  // hrStockMovements is the one collection in this module with a scoped read
  // rule, so this subscription really can be denied — without an onError it
  // fails to an empty array and the whole card silently disappears, which
  // reads as "this item has no history" rather than "you can't see it".
  useEffect(() => {
    if (!itemId) return
    return inventoryService.subscribeToStockMovements(
      itemId,
      (next) => {
        setMovementsDenied(false)
        setMovements(next)
      },
      () => {
        setMovementsDenied(true)
        setMovements([])
      },
    )
  }, [itemId])

  const totalOnHand = useMemo(() => levels.reduce((sum, l) => sum + l.quantityOnHand, 0), [levels])
  // A voided entry's stock effect is already reversed on the levels above, so
  // it stays in the ledger for audit but never counts toward a total.
  const activeMovements = useMemo(() => movements.filter((m) => !m.isVoided), [movements])

  if (error) return <LoadError failure={toLoadFailure(error)} onRetry={retry} className="max-w-2xl" />

  if (loading) return <DetailSkeleton className="max-w-2xl" />

  if (!item || !itemId) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Lock className="h-8 w-8" aria-hidden="true" />}
          title={tx('Item unavailable')}
          description={tx("That item may have been removed, or your account can't read this register.")}
        />
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <Button variant="ghost" className="self-start" onClick={() => navigate('/hr/inventory')}>
        <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
        {tx('Inventory')}
      </Button>

      <Card>
        <CardHeader className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">{INVENTORY_CATEGORY_LABELS[item.category]}</Badge>
            {item.isArchived && <Badge variant="warning">{tx('Archived')}</Badge>}
          </div>
          <CardTitle>{item.name}</CardTitle>
          <p className="text-xs text-muted-foreground">
            {tx('{unitCost} each · {totalOnHand} on hand across all outlets', { unitCost: formatIdr(item.unitCost), totalOnHand })}
          </p>
        </CardHeader>
        <CardContent className="flex flex-wrap justify-end gap-2">
          <PermissionGuard permission={PERMISSIONS.HR_INVENTORY_MANAGE}>
            <Button variant="secondary" onClick={() => navigate(`/hr/inventory/${itemId}/edit`)}>
              <Pencil className="mr-1 h-4 w-4" aria-hidden="true" />
              {tx('Edit')}
            </Button>
          </PermissionGuard>
          <PermissionGuard permission={PERMISSIONS.HR_INVENTORY_RECORD}>
            <Button variant="secondary" onClick={() => navigate(`/hr/inventory/${itemId}/receive`)}>
              <PackagePlus className="mr-1 h-4 w-4" aria-hidden="true" />
              {tx('Receive')}
            </Button>
            <Button variant="secondary" onClick={() => navigate(`/hr/inventory/${itemId}/issue`)}>
              <PackageMinus className="mr-1 h-4 w-4" aria-hidden="true" />
              {tx('Issue')}
            </Button>
            <Button variant="secondary" onClick={() => navigate(`/hr/inventory/${itemId}/transfer`)}>
              <ArrowRightLeft className="mr-1 h-4 w-4" aria-hidden="true" />
              {tx('Transfer')}
            </Button>
          </PermissionGuard>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Stock on hand')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {levels.filter((l) => l.quantityOnHand > 0).length === 0 ? (
            <p className="text-sm text-muted-foreground">{tx('No stock on hand yet — receive some to get started.')}</p>
          ) : (
            levels
              .filter((l) => l.quantityOnHand > 0)
              .map((level) => (
                <div key={level.id} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-foreground">
                    {locationName(level.outletId)}
                    {level.sizeVariant && ` · ${level.sizeVariant}`}
                  </span>
                  <span className="flex items-baseline gap-3">
                    <span className="font-mono tabular-nums text-muted-foreground">{level.quantityOnHand}</span>
                    <PermissionGuard permission={PERMISSIONS.HR_INVENTORY_MANAGE}>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                        onClick={() => navigate(`/hr/inventory/${itemId}/adjust?level=${encodeURIComponent(level.id)}`)}
                      >
                        <SquarePen className="h-3.5 w-3.5" aria-hidden="true" />
                        {tx('Adjust')}
                      </button>
                    </PermissionGuard>
                  </span>
                </div>
              ))
          )}
        </CardContent>
      </Card>

      {movementsDenied && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Movement history')}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {tx("Your role can't read the stock movement ledger. Stock on hand above is still accurate — ask HR if you think that's wrong.")}
            </p>
          </CardContent>
        </Card>
      )}

      {movements.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-baseline justify-between gap-2">
            <CardTitle>{tx('Movement history')}</CardTitle>
            {activeMovements.length !== movements.length && (
              <span className="text-xs text-muted-foreground">
                {tx('{value} voided', { value: movements.length - activeMovements.length })}
              </span>
            )}
          </CardHeader>
          <CardContent>
            <Timeline>
              {movements.map((movement) => {
                const issuedTo = formatIssuedTo(movement)
                return (
                  <TimelineItem
                    key={movement.id}
                    title={
                      <span className={`flex flex-col gap-1 ${movement.isVoided ? 'opacity-60' : ''}`}>
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <StatusPill
                            tone={movement.isVoided ? 'neutral' : MOVEMENT_TYPE_TONE[movement.movementType]}
                            icon={MOVEMENT_TYPE_ICON[movement.movementType]}
                            label={MOVEMENT_TYPE_LABELS[movement.movementType]}
                          />
                          <span
                            className={`font-mono tabular-nums text-foreground ${movement.isVoided ? 'line-through' : ''}`}
                          >
                            {movement.quantityDelta > 0 ? '+' : ''}
                            {movement.quantityDelta}
                            {movement.sizeVariant && ` (${movement.sizeVariant})`}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {locationName(movement.outletId)} · {txServer(movement.reason)}
                          </span>
                          <PermissionGuard permission={PERMISSIONS.HR_INVENTORY_MANAGE}>
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                              onClick={() => navigate(`/hr/inventory/${itemId}/movements/${movement.id}/edit`)}
                            >
                              <SquarePen className="h-3.5 w-3.5" aria-hidden="true" />
                              {movement.isVoided ? tx('View') : tx('Correct')}
                            </button>
                          </PermissionGuard>
                        </span>
                        {movement.isVoided && (
                          <span className="text-xs text-muted-foreground">
                            {tx('Voided{value} · stock reversed', { value: movement.voidReason ? ` — ${movement.voidReason}` : '' })}
                          </span>
                        )}
                        {issuedTo && <span className="text-xs text-muted-foreground">{issuedTo}</span>}
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {formatMovementCost(movement)}
                        </span>
                      </span>
                    }
                    timestamp={formatDateTime(movement.createdAt)}
                  />
                )
              })}
            </Timeline>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
