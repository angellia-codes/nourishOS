import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Plus } from 'lucide-react'
import { Badge, Button, Card, CardContent } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadError, PermissionGuard } from '@/components/shared'
import { useLoadState } from '@/hooks'
import { PERMISSIONS } from '@/constants'
import { outletName } from '@/features/security/securityFormat'
import { tx, useLang } from '@/lib/i18n'
import { formatStampTime } from '@/utils'
import type { VendorLoading } from '@/types'
import { vendorName } from '../../shiftReports/securityShiftReportFormat'
import * as vendorLoadingService from '../vendorLoadingService'

/** vendor-loading-assist.md §2: every vendor visit, newest first. */
export function VendorLoadingListPage() {
  useLang()
  const navigate = useNavigate()
  const [loadings, setLoadings] = useState<VendorLoading[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    return vendorLoadingService.subscribeToVendorLoadings(setLoadings, fail)
  }, [attempt, fail])

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Vendor Loading Assist')}</h1>
          <p className="text-sm text-muted-foreground">{tx('Photos of each vendor coming in and going out.')}</p>
        </div>
        <PermissionGuard permission={PERMISSIONS.SECURITY_SHIFT_REPORTS_SUBMIT}>
          <Button className="shrink-0" onClick={() => navigate('/security/vendor-loading/new')}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {tx('New vendor')}
          </Button>
        </PermissionGuard>
      </div>

      {failure ? (
        <LoadError failure={failure} onRetry={retry} />
      ) : loadings === null ? (
        <ListSkeleton />
      ) : loadings.length === 0 ? (
        <EmptyState
          title={tx('No vendors recorded yet')}
          description={tx('Vendors recorded by security appear here.')}
          action={
            <PermissionGuard permission={PERMISSIONS.SECURITY_SHIFT_REPORTS_SUBMIT}>
              <Button variant="secondary" onClick={() => navigate('/security/vendor-loading/new')}>
                {tx('Record a vendor')}
              </Button>
            </PermissionGuard>
          }
        />
      ) : (
        <>
          {loadings.map((loading) => (
            <Link key={loading.id} to={`/security/vendor-loading/${loading.id}`}>
              <Card className="transition-colors duration-150 hover:border-primary/40">
                <CardContent className="flex items-center gap-4 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium text-foreground">
                      {vendorName(loading)} &middot; {outletName(loading.outletId)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatStampTime(new Date(loading.createdAt))}
                      {loading.vendorIn.recordedByName && ` · ${loading.vendorIn.recordedByName}`}
                    </p>
                  </div>
                  <Badge className="shrink-0" variant={loading.vendorOut ? 'success' : 'warning'}>
                    {loading.vendorOut ? tx('Vendor out') : tx('Waiting for vendor out')}
                  </Badge>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </CardContent>
              </Card>
            </Link>
          ))}
          {loadings.length === vendorLoadingService.LIST_LIMIT && (
            <p className="py-2 text-center text-xs text-muted-foreground">
              {tx('Showing the latest {value} vendors.', { value: vendorLoadingService.LIST_LIMIT })}
            </p>
          )}
        </>
      )}
    </div>
  )
}
