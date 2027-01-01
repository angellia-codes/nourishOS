import { onCall } from 'firebase-functions/v2/https'
import {
  db,
  COLLECTIONS,
  REGION,
  requireActiveUser,
  requirePermission,
  recordAuditEvent,
  newDocumentBaseFields,
  AppError,
  handleError,
  successResponse,
  PERMISSIONS,
} from '../../lib'
import { incidentPush, notifyUsersByRole } from '../../shared/notifications'
import { createTaskInternal } from '../../shared/tasks'
import { createWorkOrderInternal } from '../workOrders'
import { OUTLET_DEPARTMENTS } from '../../lib/organization'
import { INCIDENT_ROUTING, allocateIncidentNumber, getUidsForRole, type IncidentType } from './helpers'

const OUTLET_IDS = Object.keys(OUTLET_DEPARTMENTS)

const INCIDENT_TYPES = Object.keys(INCIDENT_ROUTING) as IncidentType[]
const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const
type Severity = (typeof SEVERITIES)[number]

interface IncidentPersonInput {
  name: string
  role: 'employee' | 'customer' | 'vendor' | 'other'
  employeeId?: string
}

interface CreateIncidentReportInput {
  title: string
  description: string
  incidentType: IncidentType
  severity: Severity
  location: string
  occurredAt: string // 'YYYY-MM-DDTHH:mm'
  peopleInvolved?: IncidentPersonInput[]
  witnesses?: { name: string; contact?: string }[]
  immediateActionTaken: string
  emergencyServicesCalled?: boolean
  outletId?: string
}

/** incident-report.md §8. Severity is required (AC-1); routing + investigation task + critical-severity GM/HR notify all happen in this one call (AC-2, AC-3). */
export const createIncidentReport = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    requirePermission(user, PERMISSIONS.INCIDENTS_CREATE)

    const input = (request.data ?? {}) as Partial<CreateIncidentReportInput>

    if (
      !input.title ||
      !input.description ||
      !input.incidentType ||
      !INCIDENT_TYPES.includes(input.incidentType) ||
      !input.severity ||
      !SEVERITIES.includes(input.severity) ||
      !input.location ||
      !input.occurredAt ||
      !input.immediateActionTaken
    ) {
      throw new AppError(
        'invalid-argument',
        'title, description, incidentType, severity, location, occurredAt, and immediateActionTaken are required.',
      )
    }
    if (input.incidentType === 'workplaceInjury' && typeof input.emergencyServicesCalled !== 'boolean') {
      throw new AppError('invalid-argument', 'emergencyServicesCalled is required for workplace injury reports.')
    }
    if (input.outletId && !OUTLET_IDS.includes(input.outletId)) {
      throw new AppError('invalid-argument', 'Select a valid outlet.')
    }

    const incidentNumber = await allocateIncidentNumber()
    const assignedToRole = INCIDENT_ROUTING[input.incidentType]

    const incidentRef = db.collection(COLLECTIONS.INCIDENT_REPORTS).doc()

    let linkedWorkOrderId: string | null = null
    if (input.incidentType === 'equipmentFailure') {
      linkedWorkOrderId = await createWorkOrderInternal(user, {
        title: input.title,
        description: input.description,
        location: input.location,
        priority: input.severity,
        assignedToRole: INCIDENT_ROUTING[input.incidentType],
        sourceIncidentId: incidentRef.id,
      })
    }

    const assigneeUids = await getUidsForRole(assignedToRole)
    let investigationTaskId: string | null = null
    if (assigneeUids.length > 0) {
      investigationTaskId = await createTaskInternal({
        title: `Investigate: ${input.title}`,
        description: input.description,
        taskType: 'custom',
        sourceModule: 'incidentReports',
        referenceId: incidentRef.id,
        assignedTo: assigneeUids,
        assignedBy: user.uid,
        priority: input.severity,
        tags: ['incident'],
        push: false, // Reporters type names into the incident title.
      })
    }

    await incidentRef.set({
      incidentNumber,
      title: input.title,
      description: input.description,
      incidentType: input.incidentType,
      severity: input.severity,
      location: input.location,
      occurredAt: input.occurredAt,
      peopleInvolved: input.peopleInvolved ?? [],
      witnesses: input.witnesses ?? [],
      immediateActionTaken: input.immediateActionTaken,
      emergencyServicesCalled: input.emergencyServicesCalled ?? false,
      reportedBy: user.uid,
      assignedToRole,
      investigationTaskId,
      linkedWorkOrderId,
      // Overridable so staff who work across outlets can file for the outlet
      // it actually happened at, not their home outlet — validated above.
      outletId: input.outletId ?? user.outletId,
      departmentId: user.departmentId,
      ...newDocumentBaseFields(user.uid, 'reported'),
    })

    await recordAuditEvent({
      eventType: 'IncidentReported',
      category: 'Operations',
      module: 'operations',
      resourceType: 'incidentReport',
      resourceId: incidentRef.id,
      action: 'create',
      user,
      severity: input.severity,
      newValues: { incidentNumber, incidentType: input.incidentType, severity: input.severity },
    })

    const actionUrl = `/operations/incidents/${incidentRef.id}`
    const notifyTasks = [
      notifyUsersByRole({
        role: assignedToRole,
        module: 'operations',
        title: 'Incident Reported',
        message: `"${input.title}" (${incidentNumber}, ${input.severity}) at ${input.location}.`,
        referenceId: incidentRef.id,
        actionUrl,
        push: incidentPush(incidentNumber, input.severity === 'critical' ? 'critical' : 'reported', input.location),
        priority: input.severity === 'critical' ? 'critical' : 'high',
      }),
    ]
    if (input.incidentType === 'foodSafety') {
      notifyTasks.push(
        notifyUsersByRole({
          role: 'hrManager',
          module: 'operations',
          title: 'Food Safety Incident Reported',
          message: `"${input.title}" (${incidentNumber}) at ${input.location}.`,
          referenceId: incidentRef.id,
          actionUrl,
          push: incidentPush(incidentNumber, 'reported', input.location),
          priority: 'high',
        }),
      )
    }
    if (input.severity === 'critical') {
      notifyTasks.push(
        notifyUsersByRole({
          role: 'generalManager',
          module: 'operations',
          title: 'Critical Incident Reported',
          message: `"${input.title}" (${incidentNumber}) at ${input.location}.`,
          referenceId: incidentRef.id,
          actionUrl,
          push: incidentPush(incidentNumber, 'critical', input.location),
          priority: 'critical',
        }),
        notifyUsersByRole({
          role: 'hrManager',
          module: 'operations',
          title: 'Critical Incident Reported',
          message: `"${input.title}" (${incidentNumber}) at ${input.location}.`,
          referenceId: incidentRef.id,
          actionUrl,
          push: incidentPush(incidentNumber, 'critical', input.location),
          priority: 'critical',
        }),
      )
    }
    await Promise.all(notifyTasks)

    return successResponse({ incidentId: incidentRef.id, incidentNumber, linkedWorkOrderId }, 'Incident reported.')
  } catch (error) {
    handleError(error)
  }
})
