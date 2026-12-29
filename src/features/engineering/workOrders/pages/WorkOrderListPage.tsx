import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Badge, Button, Card, CardContent, Select, StatusPill } from '@/components/ui'
import { useLoadState } from '@/hooks'
import { EmptyState, ListSkeleton, LoadedCount, LoadError, PermissionGuard } from '@/components/shared'
import { PERMISSIONS } from '@/constants'
import { tx, txServer, useLang } from '@/lib/i18n'
import * as workOrderService from '../workOrderService'
import {
  WORK_ORDER_PRIORITY_LABELS,
  WORK_ORDER_PRIORITY_VARIANT,
  WORK_ORDER_STATUS_ICON,
  WORK_ORDER_STATUS_LABELS,
  WORK_ORDER_STATUS_TONE,
} from '../workOrderFormat'
import type { WorkOrder, WorkOrderStatus } from '@/types'

const OPEN_STATUSES: WorkOrderStatus[] = ['open', 'assigned', 'inProgress']

/** FEATURE_SPECIFICATIONS.md Module 5 — Engineering Work Orders. */
export function WorkOrderListPage() {
  useLang()
  const navigate = useNavigate()

  const [workOrders, setWorkOrders] = useState<WorkOrder[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()
  const [statusFilter, setStatusFilter] = useState<'all' | WorkOrderStatus>('all')

  useEffect(() => {
    return workOrderService.subscribeToWorkOrders(setWorkOrders, fail)
  }, [attempt, fail])

  const visible = (workOrders ?? []).filter((wo) => statusFilter === 'all' || wo.status === statusFilter)
  const openCount = (workOrders ?? []).filter((wo) => OPEN_STATUSES.includes(wo.status)).length

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Work Orders')}</h1>
          <p className="text-sm text-muted-foreground">
            <LoadedCount ready={workOrders !== null} failure={failure}>
              {tx('{openCount} open', { openCount })}
            </LoadedCount>
          </p>
        </div>
        <PermissionGuard permission={PERMISSIONS.WORK_ORDERS_ASSIGN}>
          <Button type="button" onClick={() => navigate('/engineering/work-orders/new')}>
            <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
            {tx('New Work Order')}
          </Button>
        </PermissionGuard>
      </div>

      <div className="max-w-xs">
        <Select
          aria-label={tx('Filter by status')}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | WorkOrderStatus)}
        >
          <option value="all">{tx('All statuses')}</option>
          {Object.entries(WORK_ORDER_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      {failure ? (
        <LoadError failure={failure} onRetry={retry} />
      ) : workOrders === null ? (
        <ListSkeleton />
      ) : visible.length === 0 ? (
        <EmptyState
          title={workOrders.length === 0 ? tx('No work orders yet') : tx('No work orders with this status')}
          description={
            workOrders.length === 0 ? tx('Raise one when something needs repair.') : tx('Show every status to see the rest.')
          }
          action={
            workOrders.length === 0 ? (
              <PermissionGuard permission={PERMISSIONS.WORK_ORDERS_ASSIGN}>
                <Button variant="secondary" onClick={() => navigate('/engineering/work-orders/new')}>
                  {tx('Raise a work order')}
                </Button>
              </PermissionGuard>
            ) : (
              <Button variant="secondary" onClick={() => setStatusFilter('all')}>
                {tx('Show all statuses')}
              </Button>
            )
          }
        />
      ) : (
        visible.map((wo) => (
          <Card
            key={wo.id}
            className="cursor-pointer transition-colors duration-150 hover:border-primary/40"
            onClick={() => navigate(`/engineering/work-orders/${wo.id}`)}
          >
            <CardContent className="flex flex-col gap-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-foreground">{txServer(wo.title)}</p>
                <div className="flex items-center gap-2">
                  <Badge variant={WORK_ORDER_PRIORITY_VARIANT[wo.priority]}>{WORK_ORDER_PRIORITY_LABELS[wo.priority]}</Badge>
                  <StatusPill
                    tone={WORK_ORDER_STATUS_TONE[wo.status]}
                    icon={WORK_ORDER_STATUS_ICON[wo.status]}
                    label={WORK_ORDER_STATUS_LABELS[wo.status]}
                  />
                </div>
              </div>
              {/* A typed work order's title is only its type, so the description tells two apart. */}
              {wo.type && <p className="line-clamp-2 text-sm text-foreground">{wo.description}</p>}
              <p className="text-xs text-muted-foreground">{wo.location}</p>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  )
}
