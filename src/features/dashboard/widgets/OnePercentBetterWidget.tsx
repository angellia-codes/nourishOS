import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Sprout } from 'lucide-react'
import { useLoadState } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { todayWita } from '@/features/documents/bible/strings'
import { PosterImage } from '@/features/documents/onePercentBetter/PosterImage'
import { CATEGORY_LABELS, line, longDate } from '@/features/documents/onePercentBetter/improvementFormat'
import { subscribeToLatest } from '@/features/documents/onePercentBetter/improvementService'
import type { DailyImprovement } from '@/types'
import { DashboardWidget } from './DashboardWidget'

/** one-percent-better.md §7 — the newest daily poster, on every role's dashboard. */
export function OnePercentBetterWidget() {
  const lang = useLang()
  const [post, setPost] = useState<DailyImprovement | null | undefined>(undefined)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => subscribeToLatest(setPost, fail), [attempt, fail])

  return (
    <DashboardWidget
      title={{ en: '1% Better Every Day', id: '1% Better Every Day' }}
      icon={Sprout}
      count={post === null ? 0 : undefined}
      viewAllTo="/documents/one-percent-better"
      loading={post === undefined}
      failure={failure}
      onRetry={retry}
      emptyText={{ en: 'The first daily poster will appear here.', id: 'Poster harian pertama akan tampil di sini.' }}
      className="lg:col-span-2"
    >
      {post && (
        <Link to={`/documents/one-percent-better?date=${post.date}`} className="flex items-center gap-4 rounded-md">
          <PosterImage
            storagePath={post.posterPath}
            alt=""
            className="aspect-[4/5] w-28 shrink-0 rounded-md border border-border bg-white text-muted-foreground sm:w-36"
          />
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              {post.date === todayWita() ? tx('Today') : longDate(post.date)} · {CATEGORY_LABELS[post.category]}
            </p>
            <p className="mt-1 text-lg font-semibold leading-snug text-foreground">{line(post.topic, lang)}</p>
            <p className="mt-1 text-sm text-muted-foreground">{line(post.doThis, lang)}</p>
            <p className="mt-2 text-sm font-medium text-primary">{tx('Open the poster')}</p>
          </div>
        </Link>
      )}
    </DashboardWidget>
  )
}
