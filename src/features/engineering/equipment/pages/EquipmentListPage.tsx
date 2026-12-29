import { useMemo, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Download, Plus, Upload } from 'lucide-react'
import { Button, Card, CardContent, Input, Select, StatusPill } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadedCount, LoadError, PermissionGuard } from '@/components/shared'
import { EQUIPMENT_ALL_OUTLET_ROLES, EQUIPMENT_CATEGORY_LABELS, EQUIPMENT_CRITICALITY_LABELS, EQUIPMENT_CSV_COLUMNS, EQUIPMENT_STATUS_LABELS, OUTLETS, OUTLET_AREAS, PERMISSIONS } from '@/constants'
import { useAuth, useLoadState } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { downloadCsv, toCsv, type CsvColumn } from '@/utils/csv'
import * as equipmentService from '../equipmentService'
import {
  EQUIPMENT_CRITICALITY_ICON,
  EQUIPMENT_CRITICALITY_TONE,
  EQUIPMENT_STATUS_ICON,
  EQUIPMENT_STATUS_TONE,
  formatCategorySpec,
} from '../equipmentFormat'
import type { Equipment } from '@/types'

const EXPORT_COLUMNS: CsvColumn<Equipment>[] = [
  { get header() { return 'name' }, value: (e) => e.name },
  { get header() { return 'category' }, value: (e) => e.category },
  { get header() { return 'outletCode' }, value: (e) => e.outletId },
  { get header() { return 'area' }, value: (e) => e.area },
  { get header() { return 'equipmentType' }, value: (e) => e.equipmentType ?? '' },
  { get header() { return 'manufacturer' }, value: (e) => e.manufacturer ?? '' },
  { get header() { return 'model' }, value: (e) => e.model ?? '' },
  { get header() { return 'serialNumber' }, value: (e) => e.serialNumber ?? '' },
  { get header() { return 'locationDetail' }, value: (e) => e.locationDetail ?? '' },
  { get header() { return 'departmentCode' }, value: (e) => e.departmentId ?? '' },
  { get header() { return 'criticality' }, value: (e) => (e.criticalityOverridden ? e.criticality : '') },
  { get header() { return 'installDate' }, value: (e) => e.installDate ?? '' },
  { get header() { return 'warrantyExpiryDate' }, value: (e) => e.warrantyExpiryDate ?? '' },
  { get header() { return 'serviceVendorName' }, value: (e) => e.serviceVendorName ?? '' },
  { get header() { return 'assetCode' }, value: (e) => e.assetCode },
  { get header() { return 'notes' }, value: (e) => e.notes ?? '' },
]

/** equipment-master-design.md §8 — list/filter/search over the register. */
export function EquipmentListPage() {
  useLang()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [equipment, setEquipment] = useState<Equipment[] | null>(null)
  // An elevated reader sees every outlet, and the executives sit at
  // boh_nourish_group, which holds no equipment — defaulting them to their own
  // outlet opened the register on "0 assets", which reads exactly like the
  // rules denial this page used to have. Everyone else is outlet-scoped by the
  // query itself (see subscribeToRegister), so their own outlet is the only
  // default that means anything. ProtectedRoute guarantees `profile` here, so
  // this initialiser never runs against a null.
  const [outletFilter, setOutletFilter] = useState(
    profile && EQUIPMENT_ALL_OUTLET_ROLES.includes(profile.roleId) ? '' : (profile?.outletId ?? ''),
  )
  const [areaFilter, setAreaFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [criticalityFilter, setCriticalityFilter] = useState('')
  const [showDecommissioned, setShowDecommissioned] = useState(false)
  const [search, setSearch] = useState('')

  const { failure, attempt, fail, retry } = useLoadState(profile?.roleId)

  useEffect(() => {
    if (!profile) return
    return equipmentService.subscribeToRegister(
      profile,
      setEquipment,
      // Without this the page spun forever on a rules denial rather than
      // saying anything — the failure mode that hid the unscoped query.
      fail,
    )
  }, [profile, attempt, fail])

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (equipment ?? []).filter((item) => {
      if (!showDecommissioned && item.status === 'decommissioned') return false
      if (outletFilter && item.outletId !== outletFilter) return false
      if (areaFilter && item.area !== areaFilter) return false
      if (categoryFilter && item.category !== categoryFilter) return false
      if (criticalityFilter && item.criticality !== criticalityFilter) return false
      if (
        query &&
        !item.name.toLowerCase().includes(query) &&
        !item.assetCode.toLowerCase().includes(query) &&
        !(item.serialNumber ?? '').toLowerCase().includes(query)
      ) {
        return false
      }
      return true
    })
  }, [equipment, outletFilter, areaFilter, categoryFilter, criticalityFilter, showDecommissioned, search])

  function clearFilters() {
    setOutletFilter('')
    setAreaFilter('')
    setCategoryFilter('')
    setCriticalityFilter('')
    setSearch('')
  }

  function handleExport() {
    downloadCsv(toCsv(equipment ?? [], EXPORT_COLUMNS), 'equipment-register.csv')
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Equipment')}</h1>
          <p className="text-sm text-muted-foreground">
            <LoadedCount ready={equipment !== null} failure={failure}>
              {tx('{visibleCount} asset{s}', { visibleCount: visible.length, s: visible.length === 1 ? '' : 's' })}
            </LoadedCount>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={handleExport}>
            <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {tx('Export')}
          </Button>
          <PermissionGuard permission={PERMISSIONS.EQUIPMENT_IMPORT}>
            <Button variant="secondary" onClick={() => navigate('/engineering/assets/import')}>
              <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tx('Import')}
            </Button>
          </PermissionGuard>
          <PermissionGuard permission={PERMISSIONS.EQUIPMENT_MANAGE}>
            <Button onClick={() => navigate('/engineering/assets/new')}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tx('Register equipment')}
            </Button>
          </PermissionGuard>
        </div>
      </div>

      <Input
        aria-label={tx('Search by name, asset code, or serial number')}
        placeholder={tx('Search name, asset code, or serial number…')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        <Select
          aria-label={tx('Filter by outlet')}
          value={outletFilter}
          onChange={(event) => {
            setOutletFilter(event.target.value)
            setAreaFilter('')
          }}
        >
          <option value="">{tx('All outlets')}</option>
          {OUTLETS.map((outlet) => (
            <option key={outlet.id} value={outlet.id}>
              {outlet.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label={tx('Filter by area')}
          value={areaFilter}
          disabled={!outletFilter}
          onChange={(event) => setAreaFilter(event.target.value)}
        >
          <option value="">{tx('All areas')}</option>
          {(OUTLET_AREAS[outletFilter] ?? []).map((area) => (
            <option key={area} value={area}>
              {area}
            </option>
          ))}
        </Select>
        <Select aria-label={tx('Filter by category')} value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
          <option value="">{tx('All categories')}</option>
          {Object.entries(EQUIPMENT_CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select
          aria-label={tx('Filter by criticality')}
          value={criticalityFilter}
          onChange={(event) => setCriticalityFilter(event.target.value)}
        >
          <option value="">{tx('All criticalities')}</option>
          {Object.entries(EQUIPMENT_CRITICALITY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select
          aria-label={tx('Show decommissioned')}
          value={showDecommissioned ? 'yes' : 'no'}
          onChange={(event) => setShowDecommissioned(event.target.value === 'yes')}
        >
          <option value="no">{tx('Active register')}</option>
          <option value="yes">{tx('Include decommissioned')}</option>
        </Select>
      </div>

      {failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText={tx("You may not have access to this outlet's equipment. If this looks wrong, contact Engineering.")}
        />
      ) : equipment === null ? (
        <ListSkeleton />
      ) : visible.length === 0 ? (
        <EmptyState
          title={equipment.length === 0 ? tx('No equipment registered yet') : tx('No equipment matches these filters')}
          description={
            equipment.length === 0
              ? tx('Register the first asset, or import the whole list from a CSV.')
              : tx('Clear the filters to see every active asset.')
          }
          action={
            equipment.length === 0 ? (
              <PermissionGuard permission={PERMISSIONS.EQUIPMENT_MANAGE}>
                <Button variant="secondary" onClick={() => navigate('/engineering/assets/new')}>
                  {tx('Register equipment')}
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
        visible.map((item) => (
          <Card
            key={item.id}
            className="cursor-pointer transition-colors duration-150 hover:border-primary/40"
            onClick={() => navigate(`/engineering/assets/${item.id}`)}
          >
            <CardContent className="flex items-center gap-4 p-4">
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-medium text-foreground">{item.assetCode}</span>
                  <StatusPill
                    tone={EQUIPMENT_STATUS_TONE[item.status]}
                    icon={EQUIPMENT_STATUS_ICON[item.status]}
                    label={EQUIPMENT_STATUS_LABELS[item.status]}
                  />
                  <StatusPill
                    tone={EQUIPMENT_CRITICALITY_TONE[item.criticality]}
                    icon={EQUIPMENT_CRITICALITY_ICON[item.criticality]}
                    label={EQUIPMENT_CRITICALITY_LABELS[item.criticality]}
                    className="hidden sm:inline-flex"
                  />
                </div>
                <p className="text-sm text-foreground">{item.name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatCategorySpec(item)} &middot; {OUTLETS.find((o) => o.id === item.outletId)?.name ?? item.outletId} &middot;{' '}
                  {item.area}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </CardContent>
          </Card>
        ))
      )}
    </div>
  )
}
