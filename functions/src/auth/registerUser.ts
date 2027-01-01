import { onCall } from 'firebase-functions/v2/https'
import {
  db,
  COLLECTIONS,
  REGION,
  requireAuth,
  recordAuditEvent,
  newDocumentBaseFields,
  AppError,
  handleError,
  successResponse,
} from '../lib'
import { OUTLET_DEPARTMENTS, rolesFor, ROLE_PERMISSIONS } from '../lib/organization'
import { positionsFor } from '../lib/positions'
import { roleForPosition } from './registration'

/**
 * Self-service registration for a signed-in Google account that has no
 * users/{uid} profile yet.
 *
 * Deviates from AUTHENTICATION.md §5 ("Users are not self-registered"): the
 * HR provisioning flow that section describes has no UI or callable, so
 * without this nobody but the bootstrap superAdmin can ever reach the app.
 * The doc's guarantee is preserved where it matters — the profile is written
 * only by this function, only for the caller's own uid, only once, and only
 * with an outlet/department/role triple that exists in the org chart.
 *
 * The registrant picks themselves from the employee register (`employeeId`,
 * 2027-01-01), and name, outlet, department and role all come from that
 * record. Nothing proves the Google account belongs to that person, so the
 * choice is saved as `registeredEmployeeId` and NOT as `employeeId`: the
 * latter opens the employee's own records (employee communications, WhatsApp
 * messages, Bible access) and must wait for a verified link.
 *
 * This is the one callable that cannot start with requireActiveUser: the
 * profile it reads is precisely what does not exist yet. requireAuth plus the
 * "already registered" guard is the whole trust boundary here.
 */

interface RegisterUserInput {
  employeeId?: string
  // ponytail: fullName/outletId/departmentId/roleId is what a browser still on
  // the pre-2027-01-01 build sends. Remove once every device has updated.
  fullName?: string
  outletId?: string
  departmentId?: string
  roleId?: string
}

interface Registration {
  name: string
  outletId: string
  departmentId: string
  roleId: string
  employeeId: string | null
}

async function fromEmployee(employeeId: string): Promise<Registration> {
  const snap = await db.collection(COLLECTIONS.EMPLOYEES).doc(employeeId).get()
  const employee = snap.data()
  if (!employee || employee.status !== 'active') {
    throw new AppError('not-found', 'That name is no longer available. Please choose again.')
  }
  const { outletId, departmentId, position } = employee as Record<string, string>
  const roleId = positionsFor(outletId, departmentId).includes(position)
    ? roleForPosition(outletId, departmentId, position)
    : null
  if (!roleId) {
    throw new AppError('failed-precondition', 'This role has no permission set configured. Please contact HR.')
  }
  return { name: (employee.fullName as string).trim(), outletId, departmentId, roleId, employeeId }
}

function fromTypedName({ fullName, outletId, departmentId, roleId }: RegisterUserInput): Registration {
  const name = fullName?.trim()
  if (!name) {
    throw new AppError('invalid-argument', 'Full name is required.')
  }
  if (name.length > 120) {
    throw new AppError('invalid-argument', 'Full name must be 120 characters or fewer.')
  }

  if (!outletId || !OUTLET_DEPARTMENTS[outletId]) {
    throw new AppError('invalid-argument', 'Select a valid outlet.')
  }
  const departments = OUTLET_DEPARTMENTS[outletId]
  if (!departmentId || !departments.includes(departmentId)) {
    throw new AppError('invalid-argument', 'Select a department that exists at this outlet.')
  }
  // rolesFor, not DEPARTMENT_ROLES: `kitchen` and `wholefood_retail` offer
  // different ladders per outlet (organization.ts's OUTLET_ONLY_ROLES), so a
  // department-only check would let a Chief Baker register at a restaurant.
  const roles = rolesFor(outletId, departmentId)
  if (!roleId || !roles.includes(roleId)) {
    throw new AppError('invalid-argument', 'Select a role that exists in this department at this outlet.')
  }
  return { name, outletId, departmentId, roleId, employeeId: null }
}

export const registerUser = onCall({ region: REGION }, async (request) => {
  try {
    const uid = requireAuth(request)
    const input = (request.data ?? {}) as RegisterUserInput
    if (input.employeeId !== undefined && (typeof input.employeeId !== 'string' || !/^[^/]+$/.test(input.employeeId))) {
      throw new AppError('invalid-argument', 'Select your name.')
    }
    const { name, outletId, departmentId, roleId, employeeId } = input.employeeId
      ? await fromEmployee(input.employeeId)
      : fromTypedName(input)

    const userRef = db.collection(COLLECTIONS.USERS).doc(uid)
    if ((await userRef.get()).exists) {
      throw new AppError('already-exists', 'This account is already registered.')
    }

    // roles/{roleId} is what the client and requireActiveUser both read
    // permissions from, so a role nobody has claimed yet has to be created
    // before the profile pointing at it exists. Seeded here rather than in a
    // separate script so registration can't hand out a role with no
    // permissions attached. Existing role docs are left alone — a superAdmin
    // may have edited them.
    const roleRef = db.collection(COLLECTIONS.ROLES).doc(roleId)
    if (!(await roleRef.get()).exists) {
      const permissions = ROLE_PERMISSIONS[roleId]
      if (!permissions) {
        throw new AppError('failed-precondition', 'This role has no permission set configured. Please contact HR.')
      }
      await roleRef.set({
        name: roleId,
        description: `Seeded on first registration — RBAC.md §4/§5.`,
        permissions,
        ...newDocumentBaseFields(uid),
      })
    }

    const email = request.auth?.token.email ?? null
    const profile = {
      uid,
      email,
      displayName: name,
      photoURL: request.auth?.token.picture ?? null,
      roleId,
      departmentId,
      outletId,
      registeredEmployeeId: employeeId,
      // status 'active' — the registrant gets in immediately (confirmed
      // decision). syncUserClaims then mirrors role/department/outlet onto
      // the ID token, which is what firestore.rules reads.
      ...newDocumentBaseFields(uid),
    }
    // One account per name, checked in the same transaction as the write so two
    // people tapping the same name at once cannot both get it.
    await db.runTransaction(async (transaction) => {
      if (employeeId) {
        const claim = await transaction.get(
          db.collection(COLLECTIONS.USERS).where('registeredEmployeeId', '==', employeeId).limit(1),
        )
        if (!claim.empty) {
          throw new AppError('already-exists', 'Someone has already registered with that name. Please contact HR.')
        }
      }
      transaction.create(userRef, profile)
    })

    const registrant = {
      uid,
      email,
      displayName: name,
      roleId,
      departmentId,
      outletId,
      permissions: [],
      employeeId: null,
    }
    await recordAuditEvent({
      eventType: 'user.registered',
      category: 'auth',
      module: 'auth',
      resourceType: 'user',
      resourceId: uid,
      action: 'create',
      user: registrant,
      severity: 'high',
      newValues: { roleId, departmentId, outletId, registeredEmployeeId: employeeId },
    })

    return successResponse({ uid, roleId, departmentId, outletId }, 'Registration complete.')
  } catch (error) {
    return handleError(error)
  }
})
