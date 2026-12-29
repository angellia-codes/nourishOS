import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, List, Pencil, Plus, Sprout, X } from 'lucide-react'
import { PERMISSIONS } from '@/constants'
import { useLoadState } from '@/hooks/useLoadState'
import { usePermissions } from '@/hooks/usePermissions'
import { tx, useLang } from '@/lib/i18n'
import { useLanguageStore } from '@/store'
import type { DailyImprovement } from '@/types'
import { Book } from '../bible/book/Book'
import { useBookNavigation, type Layout } from '../bible/book/useBookNavigation'
import { useMedia } from '../bible/book/useMedia'
import { safeGet, safeSet, todayWita } from '../bible/strings'
import { buildVolume, dayNumber, monthOf, posterKey, shiftMonth, type ImprovementPage } from './improvementBook'
import { CATEGORY_LABELS, line, longDate, monthName } from './improvementFormat'
import { getEarliest, subscribeToLatest, subscribeToMonth } from './improvementService'
import { PosterImage } from './PosterImage'
import '../bible/bible.css'
import './better.css'

const LAST_OPENED = 'onePercentBetter.lastOpenedDate'
const OPENING_MS = 1400
const HUB = '/documents/one-percent-better'
/** Names, so the same in both languages. */
const COVER_NAME = ['Better', 'Every Day']
const COMPANY = 'PT Nourish Group Indonesia'

/**
 * /documents/one-percent-better — the daily poster book (one-percent-better.md
 * §6). Uses the Bible reader's book, page turns and paper, and like it renders
 * outside the app layout. One month is one volume; it opens on the newest post,
 * or on `?date=` from a notification or the dashboard.
 */
export function OnePercentBetterPage() {
  const lang = useLang()
  const [params] = useSearchParams()
  const linked = params.get('date')
  const [latest, setLatest] = useState<DailyImprovement | null | undefined>(undefined)
  const [earliestMonth, setEarliestMonth] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [posts, setPosts] = useState<{ month: string; rows: DailyImprovement[] } | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => subscribeToLatest(setLatest, fail), [attempt, fail])
  // Only decides how far back the arrows go, so a failure just leaves them off.
  useEffect(() => {
    getEarliest().then((post) => setEarliestMonth(post ? monthOf(post.date) : null), () => undefined)
  }, [attempt])

  const linkedMonth = linked && /^\d{4}-\d{2}-\d{2}$/.test(linked) ? monthOf(linked) : null
  const month = picked ?? linkedMonth ?? (latest === undefined ? null : monthOf(latest?.date ?? todayWita()))

  useEffect(() => {
    if (!month) return
    return subscribeToMonth(month, (rows) => setPosts({ month, rows }), fail)
  }, [month, attempt, fail])

  const ready = month !== null && latest !== undefined && posts?.month === month
  return (
    <div className="bible-root" lang={lang}>
      {failure ? (
        <div className="m-auto flex max-w-sm flex-col items-center gap-4 p-6 text-center" role="alert">
          <p>{failure === 'denied' ? tx('You don’t have access to this book.') : tx('The book didn’t load. Check your signal and try again.')}</p>
          <button type="button" className="bible-pill" onClick={retry}>
            {tx('Try again')}
          </button>
        </div>
      ) : !ready ? (
        <div className="m-auto" role="status" aria-label={tx('Loading')}>
          <div className="bible-kraft bible-skeleton" style={{ width: 200, height: 270, borderRadius: 12 }} />
        </div>
      ) : (
        <Volume
          key={month}
          month={month}
          posts={posts.rows}
          initialDate={picked ? null : linked}
          skipCover={picked !== null || linked !== null}
          prevMonth={earliestMonth && month > earliestMonth ? shiftMonth(month, -1) : null}
          nextMonth={latest && month < monthOf(latest.date) ? shiftMonth(month, 1) : null}
          onMonth={setPicked}
        />
      )}
    </div>
  )
}

interface VolumeProps {
  month: string
  posts: DailyImprovement[]
  initialDate: string | null
  skipCover: boolean
  prevMonth: string | null
  nextMonth: string | null
  onMonth: (month: string) => void
}

function Volume({ month, posts, initialDate, skipCover, prevMonth, nextMonth, onMonth }: VolumeProps) {
  const lang = useLang()
  const setLang = useLanguageStore((s) => s.setLang)
  const navigate = useNavigate()
  const { can } = usePermissions()
  const canPublish = can(PERMISSIONS.DAILY_IMPROVEMENT_PUBLISH)
  const reducedMotion = useMedia('(prefers-reduced-motion: reduce)')
  const layout: Layout = useMedia('(min-width: 1024px)') ? 'spread' : 'single'

  const { spreads, pages } = useMemo(() => buildVolume(posts), [posts])
  const newest = posts[posts.length - 1]
  const start = initialDate ?? newest?.date
  const nav = useBookNavigation({
    pages,
    spreads,
    layout,
    initialKey: start ? posterKey(start) : 'contents',
    reducedMotion,
    fallbackKey: 'contents',
    storageKey: null,
  })

  // As in the Bible: the cover plays on the first open of the Makassar day, and a direct link skips it.
  const [phase, setPhase] = useState<'closed' | 'opening' | 'open'>(() =>
    skipCover || safeGet(LAST_OPENED) === todayWita() ? 'open' : 'closed',
  )
  const openBook = () => {
    safeSet(LAST_OPENED, todayWita())
    if (reducedMotion) return setPhase('open')
    setPhase('opening')
    window.setTimeout(() => setPhase('open'), OPENING_MS)
  }

  const interactive = phase === 'open'
  const cover = !interactive && (
    <button type="button" className="bible-cover bible-kraft" onClick={openBook} aria-label={tx('Open 1% Better Every Day')}>
      <span className="bible-spine is-left" aria-hidden="true" />
      <span className="bible-kraft-frame" style={{ left: 40, right: 16, top: 16, bottom: 16 }} aria-hidden="true" />
      <span className="absolute inset-x-0 top-[52px] ml-10 mr-4 block text-center">
        <span className="bible-kraft-mark">NOURISH</span>
        <span className="better-one mt-4">1%</span>
        <span className="mt-1 block text-[30px] font-extrabold leading-[1.08] tracking-[-0.015em]">
          {COVER_NAME[0]}
          <br />
          {COVER_NAME[1]}
        </span>
        <span className="mt-3 block text-[15px] font-semibold">{monthName(month)}</span>
      </span>
      <span className="bible-seal absolute bottom-[84px] left-[calc(50%+12px)] -ml-[38px]" aria-hidden="true">
        <Sprout className="h-[34px] w-[34px]" strokeWidth={1.8} />
      </span>
      <span className="bible-mono absolute inset-x-0 bottom-[34px] ml-10 mr-4 block text-center text-[11px] font-semibold uppercase">
        {COMPANY}
      </span>
    </button>
  )

  const renderPage = (page: ImprovementPage) => {
    if (page.type === 'poster' && page.post) return <PosterPage post={page.post} number={page.number} />
    if (page.type === 'details' && page.post) return <DetailsPage post={page.post} number={page.number} canEdit={canPublish} />
    if (page.type === 'contents') return <ContentsPage month={month} posts={posts} pages={pages} goTo={nav.goTo} />
    return <KraftPage back={page.type === 'back'} />
  }

  return (
    <>
      <header className="bible-header">
        <button type="button" className="bible-icon-btn" aria-label={tx('Close the book')} onClick={() => navigate('/documents')}>
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <h1 className="min-w-0 flex-1">
          <span className="bible-eyebrow block">NOURISH</span>
          <span className="block truncate text-base font-bold leading-tight">{tx('1% Better Every Day')}</span>
        </h1>
        {canPublish && (
          <button type="button" className="bible-icon-btn sm:px-3.5" aria-label={tx('Add today’s post')} onClick={() => navigate(`${HUB}/new`)}>
            <Plus className="h-5 w-5" aria-hidden="true" />
            <span className="max-sm:hidden">{tx('Add today’s post')}</span>
          </button>
        )}
        <div className="bible-seg" role="group" aria-label={tx('Language')}>
          {(['en', 'id'] as const).map((l) => (
            <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <div className={`bible-nav-row ${interactive ? '' : 'invisible'}`}>
        <button type="button" className="bible-round-btn" aria-label={tx('Previous month')} disabled={!prevMonth} onClick={() => prevMonth && onMonth(prevMonth)}>
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <span className="min-w-[9.5rem] text-center text-[15px] font-semibold">{monthName(month)}</span>
        <button type="button" className="bible-round-btn" aria-label={tx('Next month')} disabled={!nextMonth} onClick={() => nextMonth && onMonth(nextMonth)}>
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
        <button type="button" className="bible-icon-btn has-label" onClick={() => nav.goTo('contents')}>
          <List className="h-5 w-5" aria-hidden="true" />
          <span className="max-sm:hidden">{tx('Contents')}</span>
          <span className="sr-only sm:hidden">{tx('Contents')}</span>
        </button>
      </div>

      <main className={`bible-stage ${phase === 'opening' ? 'is-opening' : ''}`}>
        <Book
          layout={layout}
          pages={pages}
          spreads={spreads}
          position={nav.position}
          currentKey={nav.currentKey}
          flip={nav.flip}
          reducedMotion={reducedMotion}
          renderPage={renderPage}
          onPrev={interactive ? nav.prev : () => undefined}
          onNext={interactive ? nav.next : () => undefined}
          consumeFocusRequest={nav.consumeFocusRequest}
          closed={phase === 'closed'}
        >
          {cover}
        </Book>
      </main>

      <footer className="bible-footer">
        {interactive ? (
          <>
            <button type="button" className="bible-round-btn" aria-label={tx('Previous page')} disabled={nav.position === 0} onClick={nav.prev}>
              <ChevronLeft className="h-[22px] w-[22px]" aria-hidden="true" />
            </button>
            <p className="bible-counter bible-mono tabular" aria-live="polite">
              {nav.announcement || '–'} / {pages.filter((p) => p.number > 0).length}
            </p>
            <button type="button" className="bible-round-btn" aria-label={tx('Next page')} disabled={nav.position >= nav.count - 1} onClick={nav.next}>
              <ChevronRight className="h-[22px] w-[22px]" aria-hidden="true" />
            </button>
          </>
        ) : (
          <p className="bible-hint">{tx('Tap the book to open it')}</p>
        )}
      </footer>
    </>
  )
}

// ---- Pages -------------------------------------------------------------------

function PageFoot({ number, className = '' }: { number: number; className?: string }) {
  return (
    <div className={`bible-page-foot bible-mono ${className}`} aria-hidden="true">
      <span>NOURISH</span>
      <span className="tabular">{number}</span>
    </div>
  )
}

function PosterPage({ post, number }: { post: DailyImprovement; number: number }) {
  const lang = useLang()
  const topic = line(post.topic, lang)
  return (
    <div className="flex h-full flex-col">
      <h2 className="sr-only" tabIndex={-1} data-page-heading>
        {tx('Day {day}', { day: dayNumber(post.date) })}: {topic}
      </h2>
      <div className="better-poster">
        <PosterImage storagePath={post.posterPath} alt={topic} link />
      </div>
      <PageFoot number={number} className="better-poster-foot" />
    </div>
  )
}

function Block({ kind, title, icon, children }: { kind: 'do' | 'avoid' | 'impact'; title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className={`better-block is-${kind}`}>
      <h3>
        {icon}
        {title}
      </h3>
      <p>{children}</p>
    </section>
  )
}

function DetailsPage({ post, number, canEdit }: { post: DailyImprovement; number: number; canEdit: boolean }) {
  const lang = useLang()
  const navigate = useNavigate()
  return (
    <div className="bible-frame">
      <p className="bible-run bible-mono">
        {tx('Day {day}', { day: dayNumber(post.date) })} · {CATEGORY_LABELS[post.category]}
      </p>
      <div className="bible-page-body">
        <h2 className="bible-h1" tabIndex={-1} data-page-heading>
          {line(post.topic, lang)}
        </h2>
        <p className="bible-desc">
          {longDate(post.date)}
          {post.audience && ` · ${post.audience}`}
        </p>
        <Block kind="do" title={tx('Do')} icon={<Check className="h-4 w-4" aria-hidden="true" />}>
          {line(post.doThis, lang)}
        </Block>
        <Block kind="avoid" title={tx('Don’t')} icon={<X className="h-4 w-4" aria-hidden="true" />}>
          {line(post.avoid, lang)}
        </Block>
        <Block kind="impact" title={tx('Why it matters')} icon={<Sprout className="h-4 w-4" aria-hidden="true" />}>
          {line(post.impact, lang)}
        </Block>
        {canEdit && (
          <button
            type="button"
            className="mt-3 flex min-h-12 flex-none items-center gap-1.5 self-start pr-2 text-[13.5px] font-semibold"
            style={{ color: 'var(--bible-pandan)' }}
            onClick={() => navigate(`${HUB}/${post.date}/edit`)}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            {tx('Edit this post')}
          </button>
        )}
      </div>
      <PageFoot number={number} />
    </div>
  )
}

function ContentsPage({ month, posts, pages, goTo }: { month: string; posts: DailyImprovement[]; pages: ImprovementPage[]; goTo: (key: string) => void }) {
  const lang = useLang()
  const numberOf = new Map(pages.map((p) => [p.key, p.number]))
  return (
    <div className="bible-frame">
      <p className="bible-run bible-mono">{tx('1% Better Every Day')}</p>
      <div className="bible-page-body">
        <h2 className="bible-h1" tabIndex={-1} data-page-heading>
          {monthName(month)}
        </h2>
        {posts.length === 0 ? (
          <p className="bible-desc">{tx('No posts this month yet. Each day’s poster appears here once HR publishes it.')}</p>
        ) : (
          posts.map((post) => (
            <button key={post.date} type="button" className="bible-row" onClick={() => goTo(posterKey(post.date))}>
              <span className="bible-row-num tabular">{dayNumber(post.date)}</span>
              <span className="min-w-0 flex-1">
                <span className="block">{line(post.topic, lang)}</span>
                <span className="bible-muted block text-[12px] font-normal leading-snug">{CATEGORY_LABELS[post.category]}</span>
              </span>
              <span className="bible-row-num tabular">{numberOf.get(posterKey(post.date))}</span>
            </button>
          ))
        )}
      </div>
      <PageFoot number={1} />
    </div>
  )
}

/** Inside cover and back cover. The three lines are the posters' own slogan. */
function KraftPage({ back }: { back: boolean }) {
  useLang()
  return (
    <div className={`bible-kraft relative flex h-full flex-col items-center justify-center gap-5 p-10 text-center ${back ? '' : 'is-inside'}`}>
      <span className={`bible-spine ${back ? 'is-right' : 'is-left'}`} aria-hidden="true" />
      <span className="bible-kraft-frame" style={{ inset: 16 }} aria-hidden="true" />
      <span className="bible-seal" aria-hidden="true">
        <Sprout className="h-[34px] w-[34px]" strokeWidth={1.8} />
      </span>
      <h2 className="text-[21px] font-bold leading-snug" tabIndex={-1} data-page-heading>
        {tx('Small Actions.')}
        <br />
        {tx('Smart Savings.')}
        <br />
        {tx('Stronger Together.')}
      </h2>
    </div>
  )
}
