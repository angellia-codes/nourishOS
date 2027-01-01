import { PERMISSIONS, type AuthedUser } from '../../lib'
import { OUTLET_NAMES } from '../../lib/organization'
import { notifyUsersByPermission } from '../../shared/notifications'
import { vendorReportPush } from '../../shared/notifications/pushCopy'

const VENDOR_NAMES: Record<string, string> = {
  water: 'Water',
  gas: 'Gas',
  waste: 'Waste',
  pestControl: 'Pest Control',
}

/**
 * vendor-loading-assist.md §4: goes to everyone who can open the page, except
 * the guard who did it. A vendor arriving only shows in the app; the report
 * submitted once they leave also goes to phones.
 */
export async function notifyVendorLoading(
  event: 'vendorIn' | 'submitted',
  loading: { id: string; outletId: string; vendor: string; otherVendor: string },
  user: AuthedUser,
): Promise<void> {
  const submitted = event === 'submitted'
  const outlet = OUTLET_NAMES[loading.outletId]
  const vendor = loading.otherVendor || VENDOR_NAMES[loading.vendor]
  await notifyUsersByPermission({
    permission: PERMISSIONS.SECURITY_SHIFT_REPORTS_READ,
    exceptUid: user.uid,
    module: 'security',
    title: submitted ? 'Vendor loading report submitted' : 'Vendor in',
    message: `${outlet} · ${vendor} · ${user.displayName || 'A guard'}`,
    referenceId: loading.id,
    actionUrl: `/security/vendor-loading/${loading.id}`,
    priority: submitted ? 'medium' : 'informational',
    push: submitted ? vendorReportPush(outlet, VENDOR_NAMES[loading.vendor] ?? null) : undefined,
  })
}
