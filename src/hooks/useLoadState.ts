import { useCallback, useEffect, useMemo, useState } from 'react'

/** `denied`: retrying won't help, the role can't read this. `failed`: anything else — offline, a missing index. */
export type LoadFailure = 'denied' | 'failed'

/** Firestore says `permission-denied`; ApiError carries API.md §26's `PERMISSION_DENIED`. */
export function toLoadFailure(error: unknown): LoadFailure {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
  return code.toLowerCase().replace(/_/g, '-').endsWith('permission-denied') ? 'denied' : 'failed'
}

/**
 * Failure and retry for a page's reads. Pass `fail` as a subscription's
 * `onError` (or a promise's `.catch`) and list `attempt` in the effect's deps:
 * an errored `onSnapshot` listener is dead, so `retry` has to re-run the effect
 * to open a new one.
 *
 * Pass `source` when the same mounted page can switch to other data (the picked
 * role, month or search term), so an old failure doesn't cover the new read.
 *
 * `fail` and `retry` are stable; the returned object changes with `failure`, so
 * destructure it rather than putting it in a dependency array.
 */
export function useLoadState(source?: string | number | null) {
  const [failure, setFailure] = useState<LoadFailure | null>(null)
  const [attempt, setAttempt] = useState(0)

  const fail = useCallback((error?: unknown) => setFailure(toLoadFailure(error)), [])
  const retry = useCallback(() => {
    setFailure(null)
    setAttempt((current) => current + 1)
  }, [])

  useEffect(() => setFailure(null), [source])

  // A read that failed offline recovers by itself once the connection is back.
  useEffect(() => {
    if (failure !== 'failed') return
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [failure, retry])

  return useMemo(() => ({ failure, attempt, fail, retry }), [failure, attempt, fail, retry])
}
