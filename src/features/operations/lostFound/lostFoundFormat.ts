import { Inbox, Clock, Check, AlertTriangle, Trash2, Gift, type LucideIcon } from 'lucide-react'
import type { StatusTone } from '@/components/ui'
import { txMap } from '@/lib/i18n'
import type { LostFoundCategory, LostFoundStatus, LostFoundValueTier } from '@/types'

export { formatReportDate as formatLostFoundDate } from '@/features/operations/dailyUpdates/dailyUpdateFormat'

/** lost-and-found-report.md §5 — suggested category hold periods (days), pending policy sign-off. */
export const RETENTION_DAYS: Record<LostFoundCategory, number> = {
  documents: 90,
  electronics: 60,
  jewelry: 60,
  wallet: 60,
  bag: 30,
  clothing: 30,
  eyewear: 30,
  keys: 30,
  other: 14,
}

/**
 * Photos are plain `files` documents; the resourceType is what separates the
 * shot taken when the item was logged from the handover shot taken when it was
 * returned. Same convention Work Orders uses for before/after.
 */
export const LOST_FOUND_PHOTO_ITEM = 'lostFoundItem'
export const LOST_FOUND_PHOTO_CLAIM = 'lostFoundClaim'

export const LOST_FOUND_CATEGORY_LABELS: Record<LostFoundCategory, string> = txMap({
  electronics: 'Electronics',
  wallet: 'Wallet',
  bag: 'Bag',
  clothing: 'Clothing',
  jewelry: 'Jewelry',
  documents: 'Documents',
  keys: 'Keys',
  eyewear: 'Eyewear',
  other: 'Other',
})

export const LOST_FOUND_STATUS_LABELS: Record<LostFoundStatus, string> = txMap({
  logged: 'Logged',
  claimPending: 'Claim Pending',
  returned: 'Returned',
  unclaimed: 'Unclaimed',
  disposed: 'Disposed',
  donated: 'Donated',
})

/** STYLE_GUIDE.md § Shared components — StatusPill tone/icon mapping for the status Badge. */
export const LOST_FOUND_STATUS_TONE: Record<LostFoundStatus, StatusTone> = {
  logged: 'info',
  claimPending: 'warning',
  returned: 'success',
  unclaimed: 'error',
  disposed: 'neutral',
  donated: 'neutral',
}

export const LOST_FOUND_STATUS_ICON: Record<LostFoundStatus, LucideIcon> = {
  logged: Inbox,
  claimPending: Clock,
  returned: Check,
  unclaimed: AlertTriangle,
  disposed: Trash2,
  donated: Gift,
}

export const VALUE_TIER_LABELS: Record<LostFoundValueTier, string> = txMap({
  low: 'Low value',
  medium: 'Medium value',
  high: 'High value',
})

export const VALUE_TIER_VARIANT: Record<LostFoundValueTier, 'neutral' | 'success' | 'warning' | 'error' | 'info'> = {
  low: 'neutral',
  medium: 'warning',
  high: 'error',
}
