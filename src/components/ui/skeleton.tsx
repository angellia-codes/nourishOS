import { cn } from '@/lib/utils'

/**
 * A grey block standing in for content that is still loading (design system §4.7).
 *
 * Solid `bg-border`, not `bg-border/60`: the palette is `var(--color-*)` hex, so
 * Tailwind cannot apply an opacity modifier and silently emits no rule at all —
 * which left the dashboard's skeletons invisible. A `<span>` so it is also valid
 * inside a `<p>`, e.g. a page's record count.
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn('block rounded-md bg-border motion-safe:animate-pulse', className)} />
  )
}
