import { useEffect, useState, type ReactNode } from 'react'
import { Card, CardContent, Skeleton } from '@/components/ui'
import { t, useLang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { LoadFailure } from '@/hooks'

/**
 * Loading placeholders shaped like what replaces them (design system §4.7: "no
 * spinners on list loads"). `ListSkeleton`, `TableSkeleton` and `BoardSkeleton`
 * go in a page's body, under its real title and filters. `DetailSkeleton` and
 * `FormSkeleton` stand in for the whole page, whose title is itself data.
 */

/**
 * Firestore raises no error while offline — a listener just waits — so without
 * this a dropped connection would look like an endless load.
 */
const SLOW_AFTER_MS = 10_000

function LoadingRegion({ className, children }: { className?: string; children: ReactNode }) {
  const lang = useLang()
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div role="status" aria-busy="true" className={cn('flex w-full flex-col gap-2', className)}>
      <span className="sr-only">{t({ en: 'Loading', id: 'Memuat' }, lang)}</span>
      {slow && (
        <p className="text-sm text-muted-foreground">
          {t(
            {
              en: 'Still loading. Your connection may be slow or offline.',
              id: 'Masih memuat. Koneksi Anda mungkin lambat atau terputus.',
            },
            lang,
          )}
        </p>
      )}
      {children}
    </div>
  )
}

const range = (count: number) => Array.from({ length: count }, (_, index) => index)

/** Rows of cards: name over a detail line, with a status pill on the right. */
export function ListSkeleton({ rows = 6, avatar = false }: { rows?: number; avatar?: boolean }) {
  return (
    <LoadingRegion>
      {range(rows).map((row) => (
        <Card key={row}>
          <CardContent className="flex items-center gap-4 p-4">
            {avatar && <Skeleton className="h-10 w-10 shrink-0 rounded-full" />}
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className={cn('h-4', row % 2 === 0 ? 'w-2/5' : 'w-1/3')} />
              <Skeleton className={cn('h-3', row % 2 === 0 ? 'w-3/5' : 'w-1/2')} />
            </div>
            <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
          </CardContent>
        </Card>
      ))}
    </LoadingRegion>
  )
}

/** Matches ReportTable's frame, header and row padding. */
export function TableSkeleton({ rows = 8, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <LoadingRegion>
      <div className="overflow-hidden rounded-xl border border-border">
        <div className="flex gap-4 border-b border-border bg-sunken px-4 py-3">
          {range(columns).map((column) => (
            <div key={column} className="flex-1">
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </div>
        {range(rows).map((row) => (
          <div key={row} className="flex gap-4 border-b border-border px-4 py-3 last:border-0">
            {range(columns).map((column) => (
              <div key={column} className="flex-1">
                <Skeleton className={cn('h-4', (row + column) % 2 === 0 ? 'w-full' : 'w-3/4')} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </LoadingRegion>
  )
}

/** Matches the candidate pipeline: fixed-width stage columns of small cards. */
export function BoardSkeleton({ columns = 5 }: { columns?: number }) {
  return (
    <LoadingRegion className="overflow-hidden">
      <div className="flex gap-3">
        {range(columns).map((column) => (
          <div key={column} className="flex w-64 shrink-0 flex-col gap-2">
            <Skeleton className="h-6 w-28 rounded-full" />
            {range(3 - (column % 3)).map((card) => (
              <Card key={card}>
                <CardContent className="flex flex-col gap-2 p-3">
                  <Skeleton className="h-3 w-1/3" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </CardContent>
              </Card>
            ))}
          </div>
        ))}
      </div>
    </LoadingRegion>
  )
}

/** A record page: heading and status, then cards of label/value pairs. `className` is the page's own max width. */
export function DetailSkeleton({ className, cards = 3 }: { className: string; cards?: number }) {
  return (
    <LoadingRegion className={cn('mx-auto gap-4', className)}>
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 shrink-0" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
        </div>
        <Skeleton className="h-6 w-24 shrink-0 rounded-full" />
      </div>
      {range(cards).map((card) => (
        <Card key={card}>
          <CardContent className="flex flex-col gap-4 p-6">
            <Skeleton className="h-5 w-40" />
            <FieldPairs />
          </CardContent>
        </Card>
      ))}
    </LoadingRegion>
  )
}

/** Label/value pairs with no card of their own, for a section that loads after its page. */
export function FieldsSkeleton() {
  return (
    <LoadingRegion>
      <FieldPairs />
    </LoadingRegion>
  )
}

function FieldPairs() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      {range(6).map((field) => (
        <div key={field} className="flex flex-col gap-2">
          <Skeleton className="h-3 w-1/2" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ))}
    </div>
  )
}

/** An edit form waiting for its record. `className` is the form's own max width. */
export function FormSkeleton({ className, fields = 6 }: { className: string; fields?: number }) {
  return (
    <LoadingRegion className={cn('mx-auto', className)}>
      <Card>
        <CardContent className="flex flex-col gap-5 p-6">
          <Skeleton className="h-6 w-48" />
          {range(fields).map((field) => (
            <div key={field} className="flex flex-col gap-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-12 w-full" />
            </div>
          ))}
          <Skeleton className="h-12 w-32 self-end" />
        </CardContent>
      </Card>
    </LoadingRegion>
  )
}

/**
 * A figure in a page's subtitle ("12 of 180 records"). Until the data is in, a
 * count would read as a real zero.
 */
export function LoadedCount({
  ready,
  failure,
  children,
}: {
  ready: boolean
  failure?: LoadFailure | null
  children: ReactNode
}) {
  if (failure) return <>—</>
  if (!ready) return <Skeleton className="my-0.5 h-4 w-36" />
  return <>{children}</>
}
