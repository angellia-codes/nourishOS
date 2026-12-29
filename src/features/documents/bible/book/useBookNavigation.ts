import { useCallback, useEffect, useRef, useState } from 'react'
import { safeSet, STORAGE } from '../strings'

/** What the book machinery needs of a page; each reader adds its own fields. */
export interface BookLeaf {
  key: string
  type: string
  /** 0 on boards, which carry no page number. */
  number: number
}

export type LeafSpread<P extends BookLeaf> = [P | null, P | null]

export type Layout = 'spread' | 'single'

export interface Flip {
  /** Positions in the current layout's units (spread index or page index). */
  from: number
  to: number
  dir: 1 | -1
  /** Blank riffle leaves for a long jump (§7.3) — at most six. */
  riffle: number
  stagger: number
  durationMs: number
}

const TURN_MS = 400
const FADE_MS = 200
const MAX_RIFFLE = 6

/**
 * Position in the book, page turns, and the remembered page (design guide
 * §7.2–7.4). The page key is the source of truth, not an index, so switching
 * between spread and single layouts (a resize, a rotated phone) keeps the
 * reader on the same page.
 */
export function useBookNavigation<P extends BookLeaf>(opts: {
  pages: P[]
  spreads: LeafSpread<P>[]
  layout: Layout
  initialKey: string
  reducedMotion: boolean
  /** Where a key that isn't in the book lands. */
  fallbackKey?: string
  /** Where the last page read is remembered; null to not remember it. */
  storageKey?: string | null
}) {
  const { pages, spreads, layout, reducedMotion, fallbackKey = 'title', storageKey = STORAGE.lastPageKey } = opts
  const [currentKey, setCurrentKey] = useState(() =>
    pages.some((p) => p.key === opts.initialKey) ? opts.initialKey : fallbackKey,
  )
  const [flip, setFlip] = useState<Flip | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const timer = useRef<number>()
  const focusAfterTurn = useRef(false)

  // A key that vanished (menu-only access arrived, say) falls back to the title page, or the reader's own fallback.
  useEffect(() => {
    if (!pages.some((p) => p.key === currentKey)) setCurrentKey(fallbackKey)
  }, [pages, currentKey, fallbackKey])

  const positionOf = useCallback(
    (key: string) =>
      layout === 'spread'
        ? Math.max(0, spreads.findIndex((s) => s.some((p) => p?.key === key)))
        : Math.max(0, pages.findIndex((p) => p.key === key)),
    [layout, pages, spreads],
  )
  const position = positionOf(currentKey)
  const count = layout === 'spread' ? spreads.length : pages.length

  useEffect(() => {
    if (storageKey) safeSet(storageKey, currentKey)
    const visible = layout === 'spread' ? (spreads[position] ?? []).filter(Boolean) : [pages[position]]
    const numbers = visible.map((p) => p?.number).filter(Boolean)
    setAnnouncement(numbers.join('–'))
  }, [currentKey, layout, pages, position, spreads, storageKey])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const goTo = useCallback(
    (key: string) => {
      if (!pages.some((p) => p.key === key)) return
      const from = positionOf(currentKey)
      const to = positionOf(key)
      focusAfterTurn.current = true
      if (from === to || flip) {
        setCurrentKey(key)
        return
      }
      const dir = to > from ? 1 : -1
      const distance = Math.abs(to - from)
      const riffle = reducedMotion || layout === 'single' ? 0 : Math.min(distance - 1, MAX_RIFFLE)
      const stagger = riffle > 0 ? Math.min(55, 420 / riffle) : 0
      const durationMs = reducedMotion ? FADE_MS : TURN_MS + riffle * stagger
      setFlip({ from, to, dir, riffle, stagger, durationMs })
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        setCurrentKey(key)
        setFlip(null)
      }, durationMs)
    },
    [currentKey, flip, layout, pages, positionOf, reducedMotion],
  )

  const step = useCallback(
    (delta: 1 | -1) => {
      const target = position + delta
      if (target < 0 || target >= count) return
      const key =
        layout === 'spread'
          ? (spreads[target].find((p) => p !== null) as P).key
          : pages[target].key
      goTo(key)
    },
    [count, goTo, layout, pages, position, spreads],
  )

  /** After a turn lands, focus the new page's heading (§9). */
  const consumeFocusRequest = useCallback(() => {
    const wanted = focusAfterTurn.current && !flip
    if (wanted) focusAfterTurn.current = false
    return wanted
  }, [flip])

  return {
    currentKey,
    currentPage: pages.find((p) => p.key === currentKey) ?? pages[0],
    position,
    count,
    flip,
    goTo,
    next: () => step(1),
    prev: () => step(-1),
    announcement,
    consumeFocusRequest,
  }
}
