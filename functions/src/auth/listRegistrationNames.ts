import { onCall } from 'firebase-functions/v2/https'
import { db, COLLECTIONS, REGION, requireAuth, AppError, handleError, successResponse } from '../lib'
import { positionsFor } from '../lib/positions'
import { nameOptions } from './registration'

/**
 * The Name dropdown on /register: active employees in one outlet, department
 * and position who have not been registered yet.
 *
 * Like registerUser, this cannot start with requireActiveUser: the caller has
 * no profile yet, and firestore.rules gives them no read on /employees. Any
 * signed-in Google account can therefore call it, so it returns names only
 * (plus the employee number where two people share a name) and refuses an
 * account that is already registered.
 */
export const listRegistrationNames = onCall({ region: REGION }, async (request) => {
  try {
    const uid = requireAuth(request)
    const { outletId, departmentId, position } = (request.data ?? {}) as Record<string, unknown>

    if (
      typeof outletId !== 'string' ||
      typeof departmentId !== 'string' ||
      typeof position !== 'string' ||
      !positionsFor(outletId, departmentId).includes(position)
    ) {
      throw new AppError('invalid-argument', 'Select a valid position for this department and outlet.')
    }
    if ((await db.collection(COLLECTIONS.USERS).doc(uid).get()).exists) {
      throw new AppError('already-exists', 'This account is already registered.')
    }

    const employees = await db
      .collection(COLLECTIONS.EMPLOYEES)
      .where('outletId', '==', outletId)
      .where('departmentId', '==', departmentId)
      .where('position', '==', position)
      .where('status', '==', 'active')
      .get()

    const taken = await Promise.all(
      employees.docs.map(async (doc) => {
        const claim = await db
          .collection(COLLECTIONS.USERS)
          .where('registeredEmployeeId', '==', doc.id)
          .limit(1)
          .get()
        return !claim.empty
      }),
    )

    const names = nameOptions(
      employees.docs
        .filter((_, index) => !taken[index])
        .map((doc) => ({
          id: doc.id,
          fullName: (doc.data().fullName as string | undefined) ?? '',
          employeeNumber: (doc.data().employeeNumber as string | undefined) ?? '',
        })),
    )
    return successResponse({ names }, 'Names loaded.')
  } catch (error) {
    return handleError(error)
  }
})
