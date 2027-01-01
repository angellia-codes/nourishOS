import type { AuthedUser } from '../../lib'
import { OUTLET_NAMES } from '../../lib/organization'
import { notifyUsersByRole } from '../../shared/notifications'

export async function notifyVendorLoading(
  title: 'Vendor in' | 'Vendor out',
  loading: { id: string; outletId: string; vendor: string; otherVendor: string },
  user: AuthedUser,
): Promise<void> {
  const vendor = loading.otherVendor || VENDOR_NAMES[loading.vendor]
  await notifyUsersByRole({
    role: 'generalManager',
    module: 'security',
    title,
    message: `${OUTLET_NAMES[loading.outletId]} · ${vendor} · ${user.displayName || 'A guard'}`,
    referenceId: loading.id,
    actionUrl: `/security/vendor-loading/${loading.id}`,
    priority: 'informational',
  })
}

const VENDOR_NAMES: Record<string, string> = {
  water: 'Water',
  gas: 'Gas',
  waste: 'Waste',
  pestControl: 'Pest Control',
}
