import { FirebaseError } from 'firebase/app'
import { tx } from '@/lib/i18n'

/**
 * With no connection, Firestore answers from its in-memory cache, and after a
 * cold start that cache is empty: a query "succeeds" with no rows and a listener
 * reports the document missing. Passed on as data, that reads as "No records
 * yet", or as an employee with no profile. An empty answer that came only from
 * the cache is therefore a failed read.
 */
export const offlineError = () => new FirebaseError('unavailable', tx('No connection, and nothing cached to show.'))
