import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Badge, Button, Card, CardContent, Input, Select, StatusPill } from '@/components/ui'
import { useLoadState } from '@/hooks'
import { EmptyState, ListSkeleton, LoadedCount, LoadError, PermissionGuard } from '@/components/shared'
import { PERMISSIONS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import * as lostFoundService from '../lostFoundService'
import {
  formatLostFoundDate,
  LOST_FOUND_CATEGORY_LABELS,
  LOST_FOUND_STATUS_ICON,
  LOST_FOUND_STATUS_LABELS,
  LOST_FOUND_STATUS_TONE,
  VALUE_TIER_LABELS,
  VALUE_TIER_VARIANT,
} from '../lostFoundFormat'
import type { LostFoundCategory, LostFoundItem } from '@/types'

/** lost-and-found-report.md §1/§6/§9. Search covers the "has anyone turned this in?" inquiry flow (§2 — no separate inquiry collection). */
export function LostFoundListPage() {
  useLang()
  const navigate = useNavigate()

  const [items, setItems] = useState<LostFoundItem[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'all' | LostFoundCategory>('all')

  useEffect(() => {
    return lostFoundService.subscribeToLostFoundItems(setItems, fail)
  }, [attempt, fail])

  const visible = (items ?? []).filter((item) => {
    const matchesCategory = categoryFilter === 'all' || item.category === categoryFilter
    const matchesSearch =
      search.trim() === '' ||
      `${item.itemDescription} ${item.foundLocation} ${item.itemNumber}`.toLowerCase().includes(search.toLowerCase())
    return matchesCategory && matchesSearch
  })

  const today = new Date().toISOString().slice(0, 10)
  const nearingDisposalDate = new Date()
  nearingDisposalDate.setUTCDate(nearingDisposalDate.getUTCDate() + 7)
  const nearingDisposalIso = nearingDisposalDate.toISOString().slice(0, 10)
  const nearingDisposal = (items ?? []).filter(
    (item) => (item.status === 'logged' || item.status === 'unclaimed') && item.retentionExpiresAt <= nearingDisposalIso,
  ).length

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Lost & Found')}</h1>
          <p className="text-sm text-muted-foreground">
            <LoadedCount ready={items !== null} failure={failure}>
              {tx('{nearingDisposal} item(s) nearing or past retention', { nearingDisposal })}
            </LoadedCount>
          </p>
        </div>
        <PermissionGuard permission={PERMISSIONS.LOST_FOUND_CREATE}>
          <Button type="button" onClick={() => navigate('/operations/lost-found/new')}>
            <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
            {tx('Log Found Item')}
          </Button>
        </PermissionGuard>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_220px]">
        <Input
          aria-label={tx('Search items')}
          placeholder={tx('Search description, location, or item number…')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select aria-label={tx('Filter by category')} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value as 'all' | LostFoundCategory)}>
          <option value="all">{tx('All categories')}</option>
          {Object.entries(LOST_FOUND_CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      {failure ? (
        <LoadError failure={failure} onRetry={retry} />
      ) : items === null ? (
        <ListSkeleton />
      ) : visible.length === 0 ? (
        <EmptyState
          title={items.length === 0 ? tx('Nothing logged yet') : tx('No items match')}
          description={
            items.length === 0
              ? tx('Log anything a guest leaves behind so the next shift can return it.')
              : tx('Nothing with that description has been turned in — log it if a guest reports it later.')
          }
          action={
            items.length === 0 ? (
              <PermissionGuard permission={PERMISSIONS.LOST_FOUND_CREATE}>
                <Button variant="secondary" onClick={() => navigate('/operations/lost-found/new')}>
                  {tx('Log a found item')}
                </Button>
              </PermissionGuard>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('')
                  setCategoryFilter('all')
                }}
              >
                {tx('Clear filters')}
              </Button>
            )
          }
        />
      ) : (
        visible.map((item) => (
          <Card
            key={item.id}
            className="cursor-pointer transition-colors duration-150 hover:border-primary/40"
            onClick={() => navigate(`/operations/lost-found/${item.id}`)}
          >
            <CardContent className="flex flex-col gap-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-foreground">{item.itemDescription}</p>
                <div className="flex items-center gap-2">
                  <Badge variant={VALUE_TIER_VARIANT[item.valueTier]}>{VALUE_TIER_LABELS[item.valueTier]}</Badge>
                  <StatusPill
                    tone={LOST_FOUND_STATUS_TONE[item.status]}
                    icon={LOST_FOUND_STATUS_ICON[item.status]}
                    label={LOST_FOUND_STATUS_LABELS[item.status]}
                    pulseDot={item.status === 'claimPending'}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                <span className="font-mono">{item.itemNumber}</span>{' '}{tx('· {category} · found at {foundLocation} on {foundAt}', { category: LOST_FOUND_CATEGORY_LABELS[item.category], foundLocation: item.foundLocation, foundAt: formatLostFoundDate(item.foundAt) })}
              </p>
              <p className="text-xs text-muted-foreground">
                {tx('Stored: {storageLocation} · retention until {retentionExpiresAt}{value}', { storageLocation: item.storageLocation, retentionExpiresAt: formatLostFoundDate(item.retentionExpiresAt), value: item.claimantName && ` ${tx('· claimant: {claimantName}', { claimantName: item.claimantName })}` })}
              </p>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  )
}
