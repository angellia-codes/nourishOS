import {
  doc,
  getDocsFromServer,
  onSnapshot,
  collection,
  query,
  type QueryConstraint,
  type DocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore'
import { db } from '@/services/firebase'
import { normalizeTimestamps } from './normalize'
import { offlineError } from './offline'

function mapSnap<T>(snap: DocumentSnapshot): T {
  return { id: snap.id, ...(normalizeTimestamps(snap.data()) as Record<string, unknown>) } as T
}

/**
 * Defers teardown by one macrotask.
 *
 * React StrictMode mounts every effect twice in development: subscribe →
 * cleanup → subscribe. Tearing the listener down synchronously means the same
 * listen target is removed and re-added within one tick, and firebase-js-sdk
 * 11.10.0 mis-accounts that — every listener then dies with
 * "INTERNAL ASSERTION FAILED: Unexpected state (ID: ca9)" ({"ve":-1}, the
 * target's outstanding-response count going negative), which takes the whole
 * Firestore client with it and leaves every subscribed page rendering the
 * router error boundary. Letting the second subscription start before the first
 * one is dropped keeps the target alive throughout, so the SDK just refcounts
 * it. On a real unmount this only delays cleanup by a tick.
 */
function deferUnsubscribe(unsubscribe: Unsubscribe): Unsubscribe {
  return () => {
    setTimeout(unsubscribe, 0)
  }
}

/**
 * Subscribes to a single document. Calls onChange(null) if the document
 * doesn't exist (e.g. deleted, or never created) rather than treating that
 * as onError — a missing doc is valid application state. Offline is the
 * exception, see offline.ts; the listener stays open and calls onChange once
 * the connection is back.
 */
export function subscribeToDocument<T>(
  collectionName: string,
  id: string,
  onChange: (data: T | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return deferUnsubscribe(
    onSnapshot(
      doc(db, collectionName, id),
      (snap) => {
        if (onError && !snap.exists() && snap.metadata.fromCache) onError(offlineError())
        else onChange(snap.exists() ? mapSnap<T>(snap) : null)
      },
      (error) => onError?.(error),
    ),
  )
}

/**
 * An empty answer from the cache alone means either no connection, or a list
 * that was empty when this session last opened it: the SDK replays that result
 * before the server replies. Asking the server tells the two apart, so
 * reopening an empty list, or one that just got its first record, isn't
 * reported as a failed read.
 */
export function subscribeToCollection<T>(
  collectionName: string,
  constraints: QueryConstraint[],
  onChange: (data: T[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const source = query(collection(db, collectionName), ...constraints)
  // Counts snapshots, and moves on at teardown, so a late server check never overrides something newer.
  let current = 0

  const unsubscribe = onSnapshot(
    source,
    (snap) => {
      const mine = ++current
      if (!onError || !snap.empty || !snap.metadata.fromCache) {
        onChange(snap.docs.map((d) => mapSnap<T>(d)))
        return
      }
      getDocsFromServer(source).then(
        (fresh) => {
          if (mine === current) onChange(fresh.docs.map((d) => mapSnap<T>(d)))
        },
        () => {
          if (mine === current) onError(offlineError())
        },
      )
    },
    (error) => onError?.(error),
  )

  const deferred = deferUnsubscribe(unsubscribe)
  return () => {
    current += 1
    deferred()
  }
}
