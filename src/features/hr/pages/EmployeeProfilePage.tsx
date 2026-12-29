import { useEffect, useMemo, useState } from 'react'
import { tOrEn, tx, txServer, useLang } from '@/lib/i18n'
import { ASSIGNMENT_STATUS_LABELS } from '@/features/hr/training/trainingFormat'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Archive, ClipboardCheck, GraduationCap, Hash, Pencil, RotateCcw } from 'lucide-react'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Spinner,
  StatusPill,
  Textarea,
  Timeline,
  TimelineItem,
} from '@/components/ui'
import {
  DetailSkeleton,
  EmptyState,
  ErrorMessage,
  FieldsSkeleton,
  FileList,
  FileUpload,
  ListSkeleton,
  LoadError,
  PermissionGuard,
} from '@/components/shared'
import {
  toLoadFailure,
  useFirestoreDoc,
  useFirestoreQuery,
  useLoadState,
  usePermissions,
  useRole,
  useToast,
} from '@/hooks'
import { COLLECTIONS, PERMISSIONS } from '@/constants'
import {
  BLOOD_TYPE_LABELS,
  CONTRACT_TYPE_LABELS,
  DISCIPLINARY_TYPE_LABELS,
  EMERGENCY_CONTACT_RELATIONSHIP_LABELS,
  EMPLOYMENT_STATUS_LABELS,
  MARITAL_STATUS_LABELS,
  ONBOARDING_STATUS_LABELS,
  TAX_STATUS_LABELS,
  TSHIRT_SIZE_LABELS,
  type BloodType,
  type MaritalStatus,
  type TaxStatus,
  type TshirtSize,
  RELIGION_LABELS,
} from '@/constants/hr'
import { EMPLOYEE_NUMBER_EDITOR_ROLES } from '@/constants/roles'
import { POSITION_LABELS } from '@/constants/positions'
import * as employeeService from '@/features/hr/services/employeeService'
import * as communicationService from '@/features/communications/employeeCommunication/employeeCommunicationService'
import {
  COMMUNICATION_STATUS_ICON,
  COMMUNICATION_STATUS_LABELS,
  COMMUNICATION_STATUS_TONE,
} from '@/features/communications/employeeCommunication/employeeCommunicationFormat'
import * as contractService from '@/features/hr/contracts/contractService'
import * as trainingService from '@/features/hr/training/trainingService'
import * as offboardingService from '@/features/hr/offboarding/offboardingService'
import type { Contract, DisciplinaryRecord, Training, TrainingAssignment, TrainingTopic } from '@/types'
import {
  formatIsoDate,
  formatTenure,
  isContractExpiringSoon,
  isProbationEndingSoon,
} from '@/features/hr/utils/employeeIndicators'
import { formatDate, formatDateTime } from '@/utils'
import { ApiError } from '@/services/api'
import { where, orderBy } from '@/services/firestore'
import type { Employee, EmployeeActivity, EmployeeCompensation, FileMetadata } from '@/types'
import type { EmployeeAuditLogEntry } from '@/features/hr/services/employeeService'

function ContractStatusBadge({ status }: { status: Contract['status'] }) {
  useLang()
  if (status === 'active') return <Badge variant="success">{tx('Active')}</Badge>
  if (status === 'terminated') return <Badge variant="error">{tx('Terminated')}</Badge>
  return <Badge variant="neutral">{tx('Superseded')}</Badge>
}

/**
 * One assignment row — its own component so the per-row certificate query
 * isn't a hook called inside a loop. No manual reload after completing: the
 * parent's assignments list is a live subscription, so the status flip
 * appears on its own.
 */
function TrainingAssignmentRow({
  assignment,
  trainingTitle,
}: {
  assignment: TrainingAssignment
  trainingTitle: string
}) {
  useLang()
  const toast = useToast()
  const [completing, setCompleting] = useState(false)
  // Legacy rows (no topicId) predate the canonical catalogue and have no
  // verification path — they are shown, not acted on.
  const canVerify = Boolean(assignment.topicId) && assignment.status === 'assigned'
  const { data: certificates } = useFirestoreQuery<FileMetadata>(
    COLLECTIONS.FILES,
    assignment.status === 'completed'
      ? [
          where('resourceType', '==', 'trainingCertificate'),
          where('resourceId', '==', assignment.id),
          where('fileStatus', '==', 'available'),
          orderBy('createdAt', 'desc'),
        ]
      : [],
    [assignment.id, assignment.status],
  )

  async function handleComplete() {
    setCompleting(true)
    try {
      const result = await trainingService.verifyTrainingCompletion({
        assignmentId: assignment.id,
        assessment: { passed: true },
      })
      toast.success(
        result.unlocked > 0
          ? tx('Signed off — {unlocked} further topic{s} unlocked.', { unlocked: result.unlocked, s: result.unlocked === 1 ? '' : 's' })
          : tx('Signed off.'),
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Failed to mark complete.'))
    } finally {
      setCompleting(false)
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm text-foreground">{trainingTitle}</p>
          {(assignment.dueAt || assignment.dueDate) && (
            <p className="text-xs text-muted-foreground">{tx('Due {value}', { value: formatDate(assignment.dueAt ?? assignment.dueDate) })}</p>
          )}
        </div>
        {assignment.status === 'completed' ? (
          <Badge variant="success">{tx('Completed')}</Badge>
        ) : assignment.status === 'locked' ? (
          <Badge variant="neutral">{tx('Locked')}</Badge>
        ) : canVerify ? (
          <PermissionGuard permission={PERMISSIONS.TRAINING_VERIFY}>
            <Button variant="secondary" size="sm" disabled={completing} onClick={() => void handleComplete()}>
              {completing ? <Spinner className="h-4 w-4" /> : tx('Sign off')}
            </Button>
          </PermissionGuard>
        ) : (
          <Badge variant="neutral">{ASSIGNMENT_STATUS_LABELS[assignment.status]}</Badge>
        )}
      </div>
      {assignment.status === 'completed' && (
        <div className="flex flex-col gap-2">
          <PermissionGuard permission={PERMISSIONS.TRAINING_VERIFY}>
            <FileUpload module="hr" resourceType="trainingCertificate" resourceId={assignment.id} accept="application/pdf,image/*" />
          </PermissionGuard>
          <FileList files={certificates} />
        </div>
      )}
    </div>
  )
}

function describeAuditEntry(entry: EmployeeAuditLogEntry): string {
  const changed = entry.newValues ? Object.keys(entry.newValues) : []
  if (entry.action === 'create') return tx('{userName} created this record.', { userName: entry.userName })
  if (changed.length > 0) return tx('{userName} updated {value}.', { userName: entry.userName, value: changed.join(', ') })
  return tx('{userName} {action}d this record.', { userName: entry.userName, action: entry.action })
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="break-words text-sm text-foreground">{value || '—'}</p>
    </div>
  )
}

export function EmployeeProfilePage() {
  const { employeeId } = useParams<{ employeeId: string }>()
  const navigate = useNavigate()
  const toast = useToast()

  const { can } = usePermissions()
  const { isAnyRole } = useRole()
  const { data: employee, loading, error: loadError, retry: retryLoad } = useFirestoreDoc<Employee>(COLLECTIONS.EMPLOYEES, employeeId)
  const [activities, setActivities] = useState<EmployeeActivity[]>([])
  const [auditEntries, setAuditEntries] = useState<EmployeeAuditLogEntry[] | null>(null)
  const [disciplinaryRecords, setDisciplinaryRecords] = useState<DisciplinaryRecord[] | null>(null)
  const [contracts, setContracts] = useState<Contract[] | null>(null)
  const [trainingAssignments, setTrainingAssignments] = useState<TrainingAssignment[]>([])
  const [trainings, setTrainings] = useState<Training[]>([])
  const [trainingTopics, setTrainingTopics] = useState<TrainingTopic[]>([])
  // One per card, so a history that won't load doesn't take the profile with it.
  const recordsLoad = useLoadState()
  const contractsLoad = useLoadState()
  const auditLoad = useLoadState()
  const [signingContractId, setSigningContractId] = useState<string | null>(null)

  useEffect(() => {
    if (!employeeId) return
    let cancelled = false
    communicationService
      .listCommunicationRecords(employeeId)
      .then((rows) => {
        if (!cancelled) setDisciplinaryRecords(rows)
      })
      .catch((error) => {
        if (!cancelled) recordsLoad.fail(error)
      })
    return () => {
      cancelled = true
    }
  }, [employeeId, recordsLoad.attempt, recordsLoad.fail])

  useEffect(() => {
    if (!employeeId) return
    let cancelled = false
    contractService
      .listContractsForEmployee(employeeId)
      .then((rows) => {
        if (!cancelled) setContracts(rows)
      })
      .catch((error) => {
        if (!cancelled) contractsLoad.fail(error)
      })
    return () => {
      cancelled = true
    }
  }, [employeeId, contractsLoad.attempt, contractsLoad.fail])

  useEffect(() => {
    if (!employeeId) return
    return trainingService.subscribeToAssignmentsForEmployee(employeeId, setTrainingAssignments)
  }, [employeeId])

  // Both catalogues: canonical topics for current assignments, the retired flat
  // catalogue so pre-2026-08-26 rows still resolve a title.
  useEffect(() => trainingService.subscribeToLegacyTrainings(setTrainings), [])
  useEffect(() => trainingService.subscribeToTrainingTopics(setTrainingTopics), [])

  const lang = useLang()
  const trainingTitleById = useMemo(
    () =>
      Object.fromEntries([
        ...trainings.map((t) => [t.id, t.title] as const),
        ...trainingTopics.map((topic) => [topic.id, tOrEn(topic.title, lang)] as const),
      ]),
    [trainings, trainingTopics, lang],
  )

  const { data: documents } = useFirestoreQuery<FileMetadata>(
    COLLECTIONS.FILES,
    employeeId
      ? [
          where('resourceType', '==', 'employee'),
          where('resourceId', '==', employeeId),
          where('fileStatus', '==', 'available'),
          orderBy('createdAt', 'desc'),
        ]
      : [],
    [employeeId],
  )

  const { data: contractFiles } = useFirestoreQuery<FileMetadata>(
    COLLECTIONS.FILES,
    employeeId
      ? [
          where('resourceType', '==', 'employeeContract'),
          where('resourceId', '==', employeeId),
          where('fileStatus', '==', 'available'),
          orderBy('createdAt', 'desc'),
        ]
      : [],
    [employeeId],
  )

  const [showArchiveForm, setShowArchiveForm] = useState(false)
  const [resignationDate, setResignationDate] = useState('')
  const [resignationReason, setResignationReason] = useState('')
  const [lastWorkingDate, setLastWorkingDate] = useState('')
  const [archiving, setArchiving] = useState(false)
  const [archiveError, setArchiveError] = useState<string | null>(null)

  const [showUnarchiveForm, setShowUnarchiveForm] = useState(false)
  const [unarchiveReason, setUnarchiveReason] = useState('')
  const [unarchiving, setUnarchiving] = useState(false)
  const [unarchiveError, setUnarchiveError] = useState<string | null>(null)

  // 9.1-F02 — the number is allocated from employment status at hire, so a
  // promotion/demotion between statuses leaves it wrong. Blank input = let the
  // server allocate the next free number for the current status.
  const [showNumberForm, setShowNumberForm] = useState(false)
  const [numberInput, setNumberInput] = useState('')
  const [numberReason, setNumberReason] = useState('')
  const [changingNumber, setChangingNumber] = useState(false)
  const [numberError, setNumberError] = useState<string | null>(null)

  const [assigningTraining, setAssigningTraining] = useState(false)

  const [offboardingChecklistId, setOffboardingChecklistId] = useState<string | null>(null)

  useEffect(() => {
    if (!employeeId) return
    let cancelled = false
    offboardingService.getOffboardingChecklistForEmployee(employeeId).then((row) => {
      if (!cancelled) setOffboardingChecklistId(row?.id ?? null)
    })
    return () => {
      cancelled = true
    }
  }, [employeeId])

  useEffect(() => {
    if (!employeeId) return
    return employeeService.subscribeToEmployeeActivities(employeeId, setActivities)
  }, [employeeId])

  useEffect(() => {
    if (!employeeId || !can(PERMISSIONS.EMPLOYEES_UPDATE)) return
    let cancelled = false
    employeeService
      .getEmployeeAuditLog(employeeId)
      .then((result) => {
        if (!cancelled) setAuditEntries(result.entries)
      })
      .catch((error) => {
        if (!cancelled) auditLoad.fail(error)
      })
    return () => {
      cancelled = true
    }
  }, [employeeId, can, auditLoad.attempt, auditLoad.fail])

  // §12.1 — hrManager/superAdmin only; firestore.rules blocks this read for
  // everyone else, so don't even attempt it without the permission.
  const [compensation, setCompensation] = useState<EmployeeCompensation | null>(null)
  const [loadingCompensation, setLoadingCompensation] = useState(false)
  const [showCompensationForm, setShowCompensationForm] = useState(false)
  const [compensationForm, setCompensationForm] = useState({
    basicSalary: '',
    positionAllowance: '',
    phoneAllowance: '',
    transportationAllowance: '',
    bankAccountName: '',
    bankAccountNumber: '',
  })
  const [savingCompensation, setSavingCompensation] = useState(false)
  const [compensationError, setCompensationError] = useState<string | null>(null)

  useEffect(() => {
    if (!employeeId || !can(PERMISSIONS.EMPLOYEES_READ_SENSITIVE)) return
    let cancelled = false
    setLoadingCompensation(true)
    setCompensationError(null)
    employeeService
      .getEmployeeCompensation(employeeId)
      .then((result) => {
        if (cancelled) return
        setCompensation(result)
        setLoadingCompensation(false)
      })
      .catch((error) => {
        if (cancelled) return
        // Most likely cause: the ID token's role claim hasn't caught up with
        // a recent role change yet (root CLAUDE.md Gotchas — up to ~1h, or a
        // forced refresh) even though the client-side permission check above
        // already passed off the live Firestore profile.
        setCompensationError(
          error instanceof Error && 'code' in error && (error as { code?: string }).code === 'permission-denied'
            ? tx('Access denied loading compensation — if your role changed recently, sign out and back in to refresh your session.')
            : tx('Failed to load compensation.'),
        )
        setLoadingCompensation(false)
      })
    return () => {
      cancelled = true
    }
  }, [employeeId, can])

  function openCompensationForm() {
    setCompensationForm({
      basicSalary: compensation?.basicSalary != null ? String(compensation.basicSalary) : '',
      positionAllowance: compensation?.positionAllowance != null ? String(compensation.positionAllowance) : '',
      phoneAllowance: compensation?.phoneAllowance != null ? String(compensation.phoneAllowance) : '',
      transportationAllowance:
        compensation?.transportationAllowance != null ? String(compensation.transportationAllowance) : '',
      bankAccountName: compensation?.bankAccountName ?? '',
      bankAccountNumber: compensation?.bankAccountNumber ?? '',
    })
    setCompensationError(null)
    setShowCompensationForm(true)
  }

  async function handleSaveCompensation() {
    if (!employeeId || savingCompensation) return
    setSavingCompensation(true)
    setCompensationError(null)
    try {
      await employeeService.updateEmployeeCompensation(employeeId, {
        basicSalary: Number(compensationForm.basicSalary) || 0,
        positionAllowance: compensationForm.positionAllowance ? Number(compensationForm.positionAllowance) : undefined,
        phoneAllowance: compensationForm.phoneAllowance ? Number(compensationForm.phoneAllowance) : undefined,
        transportationAllowance: compensationForm.transportationAllowance
          ? Number(compensationForm.transportationAllowance)
          : undefined,
        bankAccountName: compensationForm.bankAccountName.trim() || undefined,
        bankAccountNumber: compensationForm.bankAccountNumber.trim() || undefined,
      })
      const result = await employeeService.getEmployeeCompensation(employeeId)
      setCompensation(result)
      setShowCompensationForm(false)
      toast.success(tx('Compensation updated.'))
    } catch (error) {
      setCompensationError(error instanceof ApiError ? error.message : tx('Something went wrong. Please try again.'))
    } finally {
      setSavingCompensation(false)
    }
  }

  async function handleArchive() {
    if (!employeeId || !resignationDate || !resignationReason.trim() || !lastWorkingDate || archiving) return
    setArchiving(true)
    setArchiveError(null)
    try {
      const result = await employeeService.archiveEmployee(employeeId, resignationDate, resignationReason.trim(), lastWorkingDate)
      setOffboardingChecklistId(result.offboardingChecklistId)
      toast.success(tx('Employee archived.'))
      setShowArchiveForm(false)
    } catch (error) {
      setArchiveError(error instanceof ApiError ? error.message : tx('Something went wrong. Please try again.'))
    } finally {
      setArchiving(false)
    }
  }

  async function handleUnarchive() {
    if (!employeeId || unarchiving) return
    setUnarchiving(true)
    setUnarchiveError(null)
    try {
      await employeeService.unarchiveEmployee(employeeId, unarchiveReason.trim() || undefined)
      toast.success(tx('Employee reinstated.'))
      setShowUnarchiveForm(false)
      setUnarchiveReason('')
    } catch (error) {
      setUnarchiveError(error instanceof ApiError ? error.message : tx('Something went wrong. Please try again.'))
    } finally {
      setUnarchiving(false)
    }
  }

  async function handleChangeEmployeeNumber() {
    if (!employeeId || changingNumber) return
    setChangingNumber(true)
    setNumberError(null)
    try {
      const result = await employeeService.changeEmployeeNumber({
        employeeId,
        employeeNumber: numberInput.trim() || undefined,
        reason: numberReason.trim() || undefined,
      })
      toast.success(tx('Employee number changed to {employeeNumber}.', { employeeNumber: result.employeeNumber }))
      setShowNumberForm(false)
      setNumberInput('')
      setNumberReason('')
    } catch (error) {
      setNumberError(error instanceof ApiError ? error.message : tx('Something went wrong. Please try again.'))
    } finally {
      setChangingNumber(false)
    }
  }

  async function handleAssignTraining() {
    if (!employeeId || assigningTraining) return
    setAssigningTraining(true)
    try {
      const result = await trainingService.generateTrainingAssignments({ employeeId })
      toast.success(
        result.assigned > 0
          ? tx('{assigned} training topic{s} assigned.', { assigned: result.assigned, s: result.assigned === 1 ? '' : 's' })
          : tx('Already up to date — nothing new to assign.'),
      )
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : tx('Could not assign training.'))
    } finally {
      setAssigningTraining(false)
    }
  }

  /**
   * §9.14 — sends the most recent uploaded contract PDF into the HR → GM →
   * Director chain. The newest file wins because contractFiles is already
   * ordered createdAt desc, and re-uploading is how HR replaces a wrong PDF.
   */
  async function handleSendForSigning(contractId: string) {
    const fileId = contractFiles[0]?.id
    if (!fileId || signingContractId) return
    setSigningContractId(contractId)
    try {
      await contractService.submitContractForSigning({ contractId, fileId })
      toast.success(tx('Sent to the General Manager for signing.'))
      if (employeeId) setContracts(await contractService.listContractsForEmployee(employeeId))
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : tx('Could not send the contract for signing.'))
    } finally {
      setSigningContractId(null)
    }
  }

  if (loadError) {
    return <LoadError failure={toLoadFailure(loadError)} onRetry={retryLoad} className="max-w-3xl" />
  }

  if (loading) return <DetailSkeleton className="max-w-3xl" cards={4} />

  if (!employee) {
    return (
      <div className="mx-auto max-w-3xl">
        <EmptyState
          title={tx('Employee not found')}
          description={tx('That record may have been removed.')}
          action={
            <Button variant="secondary" onClick={() => navigate('/hr/employees')}>
              {tx('Back to employees')}
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-start gap-3 sm:flex-nowrap">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate('/hr/employees')} aria-label={tx('Back to employees')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Avatar name={employee.fullName} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold text-foreground">{employee.fullName}</h1>
            {employee.status === 'active' ? (
              <Badge variant="success">{tx('Active')}</Badge>
            ) : (
              <Badge variant="neutral">{tx('Inactive')}</Badge>
            )}
            {isProbationEndingSoon(employee) && <Badge variant="warning">{tx('Probation ending')}</Badge>}
            {isContractExpiringSoon(employee) && <Badge variant="error">{tx('Contract expiring')}</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            {tx('{employeeNumber} · {value} · Tenure {joinDate}', { employeeNumber: employee.employeeNumber, value: POSITION_LABELS[employee.position as keyof typeof POSITION_LABELS] ?? employee.position, joinDate: formatTenure(employee.joinDate) })}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 empty:hidden sm:w-auto">
          {/* createAppraisal is gated server-side on appraisals.scoreSecondary — the HR Manager's permission. */}
          <PermissionGuard permission={PERMISSIONS.APPRAISALS_SCORE_SECONDARY}>
            <Button size="sm" variant="secondary" onClick={() => navigate(`/hr/employees/${employee.id}/appraisals/new`)}>
              <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {tx('New appraisal')}
            </Button>
          </PermissionGuard>
          <PermissionGuard permission={PERMISSIONS.EMPLOYEES_UPDATE}>
            <Button size="sm" variant="secondary" onClick={() => navigate(`/hr/employees/${employee.id}/edit`)}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {tx('Edit')}
            </Button>
          </PermissionGuard>
        </div>
      </div>

      {/*
        welcome-portal.md §3.4 — only rendered once a welcome link has been
        sent, so it stays invisible for everyone hired before this module and
        for anyone HR onboards on paper.
      */}
      {employee.onboardingStatus ? (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Onboarding')}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label={tx('Status')} value={ONBOARDING_STATUS_LABELS[employee.onboardingStatus]} />
            <Field label={tx('Submitted')} value={formatIsoDate(employee.onboardingSubmittedAt?.slice(0, 10))} />
            <Field label={tx('Verified')} value={formatIsoDate(employee.onboardingVerifiedAt?.slice(0, 10))} />
            {employee.onboardingRejectionReason ? (
              <div className="col-span-2 sm:col-span-3">
                <Field label={tx('Sent back for correction')} value={employee.onboardingRejectionReason} />
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* Personal */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('Personal')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Field label={tx('Gender')} value={employee.gender === 'male' ? tx('Male') : tx('Female')} />
          <Field label={tx('Birth date')} value={formatIsoDate(employee.birthDate)} />
          <Field label={tx('Place of birth')} value={employee.birthPlace} />
          <Field label={tx("Mother's name")} value={employee.motherName} />
          <Field label={tx('National ID (NIK)')} value={employee.nationalId} />
          <Field label={tx('Tax number (NPWP)')} value={employee.taxNumber} />
          <Field
            label={tx('Tax status (PPh21)')}
            value={employee.personalTaxStatus ? TAX_STATUS_LABELS[employee.personalTaxStatus as TaxStatus] : null}
          />
          <Field label={tx('Religion')} value={employee.religion && RELIGION_LABELS[employee.religion]} />
          <Field
            label={tx('Marital status')}
            value={employee.maritalStatus ? MARITAL_STATUS_LABELS[employee.maritalStatus as MaritalStatus] : null}
          />
          <Field
            label={tx('Blood type')}
            value={employee.bloodType ? BLOOD_TYPE_LABELS[employee.bloodType as BloodType] : null}
          />
          <Field
            label={tx('T-shirt size')}
            value={employee.tshirtSize ? TSHIRT_SIZE_LABELS[employee.tshirtSize as TshirtSize] : null}
          />
          <Field label={tx('BPJS Ketenagakerjaan')} value={employee.bpjsTk} />
          <Field label={tx('BPJS Kesehatan')} value={employee.bpjsKesehatan} />
        </CardContent>
      </Card>

      {/* Contact */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('Contact')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Field label={tx('Phone')} value={employee.phone} />
          <Field label={tx('Email')} value={employee.email} />
          <Field label={tx('Address')} value={employee.address} />
          {/* HR_OPERATIONS.md §12.1 — KTP address vs. current residence. */}
          <Field label={tx('Permanent address (KTP)')} value={employee.permanentAddress} />
          <Field label={tx('Domicile address')} value={employee.domicileAddress} />
          <Field label={tx('Emergency contact')} value={employee.emergencyContactName} />
          <Field label={tx('Emergency phone')} value={employee.emergencyContactPhone} />
          {/* welcome-portal.md §4.2 — collected through the welcome link. */}
          <Field
            label={tx('Emergency relationship')}
            value={
              employee.emergencyContactRelationship === 'other'
                ? employee.emergencyContactRelationshipOther || tx('Other')
                : employee.emergencyContactRelationship
                  ? EMERGENCY_CONTACT_RELATIONSHIP_LABELS[employee.emergencyContactRelationship]
                  : null
            }
          />
          <Field label={tx('Emergency address')} value={employee.emergencyContactAddress} />
        </CardContent>
      </Card>

      {/* Employment & contract */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>{tx('Employment')}</CardTitle>
          {/* 9.1-F02 — Super Admin / Jr. HR Manager / HR & General Admin only;
              changeEmployeeNumber re-checks the same role list server-side. */}
          {!showNumberForm && isAnyRole([...EMPLOYEE_NUMBER_EDITOR_ROLES]) && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                // Starts blank on purpose: the empty input is the
                // auto-allocate path, which is the common case.
                setNumberInput('')
                setNumberReason('')
                setNumberError(null)
                setShowNumberForm(true)
              }}
            >
              <Hash className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {tx('Change number')}
            </Button>
          )}
        </CardHeader>
        {showNumberForm && (
          <CardContent className="flex flex-col gap-4 border-b border-border pb-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="employeeNumber">{tx('New employee number')}</Label>
                <Input
                  id="employeeNumber"
                  value={numberInput}
                  onChange={(e) => setNumberInput(e.target.value)}
                  placeholder="N-0087"
                />
                <p className="text-xs text-muted-foreground">
                  {tx('Currently')}{' '}<span className="font-mono">{employee.employeeNumber}</span>{tx('. Leave blank to let the system issue the next free number for this employee’s current employment status — the usual choice after a promotion from Daily Worker or OJT to staff.')}
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="employeeNumberReason">{tx('Reason')}</Label>
                <Input
                  id="employeeNumberReason"
                  value={numberReason}
                  onChange={(e) => setNumberReason(e.target.value)}
                  placeholder={tx('Promoted to staff')}
                />
                <p className="text-xs text-muted-foreground">
                  {tx('Recorded on the activity timeline and in the audit log.')}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {tx('Payslips, attendance records and communication records already issued keep the old number — they are a record of what was issued. Payroll and attendance CSV files must use the new number from the next period onward.')}
            </p>
            {numberError && <ErrorMessage message={numberError} />}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowNumberForm(false)} disabled={changingNumber}>
                {tx('Cancel')}
              </Button>
              <Button onClick={handleChangeEmployeeNumber} disabled={changingNumber}>
                {changingNumber ? tx('Saving…') : tx('Change number')}
              </Button>
            </div>
          </CardContent>
        )}
        <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Field label={tx('Employee number')} value={employee.employeeNumber} />
          <Field label={tx('Previous payroll ID')} value={employee.legacyEmployeeId} />
          <Field label={tx('Employment status')} value={EMPLOYMENT_STATUS_LABELS[employee.employmentStatus]} />
          <Field label={tx('Department')} value={employee.departmentId} />
          <Field label={tx('Outlet')} value={employee.outletId} />
          <Field label={tx('Join date')} value={formatIsoDate(employee.joinDate)} />
          <Field
            label={tx('Probation ends')}
            value={employee.probationEndDate ? formatIsoDate(employee.probationEndDate) : tx('No probation')}
          />
          <Field label={tx('Contract type')} value={CONTRACT_TYPE_LABELS[employee.contractType]} />
          <Field label={tx('Contract start')} value={formatIsoDate(employee.contractStartDate)} />
          <Field label={tx('Contract end')} value={formatIsoDate(employee.contractEndDate)} />
        </CardContent>
      </Card>

      {/* Compensation — §12.1 salary/allowances/bank, hrManager/superAdmin only */}
      <PermissionGuard permission={PERMISSIONS.EMPLOYEES_READ_SENSITIVE}>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>{tx('Compensation')}</CardTitle>
            {!showCompensationForm && (
              <Button variant="secondary" size="sm" onClick={openCompensationForm}>
                {compensation ? tx('Edit') : tx('Set compensation')}
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {showCompensationForm ? (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="basicSalary">{tx('Basic salary *')}</Label>
                    <Input
                      id="basicSalary"
                      type="number"
                      min={0}
                      value={compensationForm.basicSalary}
                      onChange={(e) => setCompensationForm((prev) => ({ ...prev, basicSalary: e.target.value }))}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="positionAllowance">{tx('Position allowance')}</Label>
                    <Input
                      id="positionAllowance"
                      type="number"
                      min={0}
                      value={compensationForm.positionAllowance}
                      onChange={(e) => setCompensationForm((prev) => ({ ...prev, positionAllowance: e.target.value }))}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="phoneAllowance">{tx('Phone allowance')}</Label>
                    <Input
                      id="phoneAllowance"
                      type="number"
                      min={0}
                      value={compensationForm.phoneAllowance}
                      onChange={(e) => setCompensationForm((prev) => ({ ...prev, phoneAllowance: e.target.value }))}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="transportationAllowance">{tx('Transportation allowance')}</Label>
                    <Input
                      id="transportationAllowance"
                      type="number"
                      min={0}
                      value={compensationForm.transportationAllowance}
                      onChange={(e) =>
                        setCompensationForm((prev) => ({ ...prev, transportationAllowance: e.target.value }))
                      }
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="bankAccountName">{tx('Bank account name')}</Label>
                    <Input
                      id="bankAccountName"
                      value={compensationForm.bankAccountName}
                      onChange={(e) => setCompensationForm((prev) => ({ ...prev, bankAccountName: e.target.value }))}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="bankAccountNumber">{tx('Bank account number')}</Label>
                    <Input
                      id="bankAccountNumber"
                      value={compensationForm.bankAccountNumber}
                      onChange={(e) => setCompensationForm((prev) => ({ ...prev, bankAccountNumber: e.target.value }))}
                    />
                  </div>
                </div>
                {compensationError && <ErrorMessage message={compensationError} />}
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setShowCompensationForm(false)}>
                    {tx('Cancel')}
                  </Button>
                  <Button
                    onClick={() => void handleSaveCompensation()}
                    disabled={!compensationForm.basicSalary}
                    loading={savingCompensation}
                  >
                    {tx('Save')}
                  </Button>
                </div>
              </div>
            ) : loadingCompensation ? (
              <FieldsSkeleton />
            ) : compensationError ? (
              <ErrorMessage message={compensationError} />
            ) : compensation ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Field label={tx('Basic salary')} value={compensation.basicSalary?.toLocaleString('id-ID')} />
                <Field label={tx('Position allowance')} value={compensation.positionAllowance?.toLocaleString('id-ID')} />
                <Field label={tx('Phone allowance')} value={compensation.phoneAllowance?.toLocaleString('id-ID')} />
                <Field
                  label={tx('Transportation allowance')}
                  value={compensation.transportationAllowance?.toLocaleString('id-ID')}
                />
                <Field label={tx('Bank account name')} value={compensation.bankAccountName} />
                <Field label={tx('Bank account number')} value={compensation.bankAccountNumber} />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{tx('No compensation data on file.')}</p>
            )}
          </CardContent>
        </Card>
      </PermissionGuard>

      {/* Disciplinary & Recognition — §12.1, shown only when set to keep the common case clean */}
      {(employee.disciplinaryType || employee.recognitionType) && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Disciplinary & Recognition')}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {employee.disciplinaryType && (
              <>
                <Field label={tx('Disciplinary action')} value={DISCIPLINARY_TYPE_LABELS[employee.disciplinaryType]} />
                <Field label={tx('Period start')} value={formatIsoDate(employee.disciplinaryStartPeriod)} />
                <Field label={tx('Period end')} value={formatIsoDate(employee.disciplinaryEndPeriod)} />
              </>
            )}
            {employee.recognitionType && (
              <>
                <Field label={tx('Recognition')} value={employee.recognitionType} />
                <Field label={tx('Recognition period')} value={formatIsoDate(employee.recognitionPeriod)} />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Employee Communication — employee_communication.md, the record behind the
          summary card above. No auto-sync between the two; HR keeps both
          independently. The register and every page for it live in the
          Communications module, because the employee themselves is an audience
          for these records and /hr is HR/GM/Director-only. */}
      <PermissionGuard permission={PERMISSIONS.EMPLOYEES_UPDATE}>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>{tx('Employee Communication')}</CardTitle>
            <Button
              variant="secondary"
              onClick={() => navigate(`/communications/employee/new?employeeId=${employeeId}`)}
            >
              {tx('New Record')}
            </Button>
          </CardHeader>
          <CardContent>
            {recordsLoad.failure ? (
              <LoadError failure={recordsLoad.failure} onRetry={recordsLoad.retry} />
            ) : disciplinaryRecords === null ? (
              <ListSkeleton rows={2} />
            ) : disciplinaryRecords.length === 0 ? (
              <p className="text-sm text-muted-foreground">{tx('No communication records.')}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {disciplinaryRecords.map((record) => (
                  <button
                    key={record.id}
                    type="button"
                    onClick={() => navigate(`/communications/employee/${record.id}`)}
                    className="flex items-center justify-between gap-2 rounded-md border border-border p-3 text-left hover:bg-border/30"
                  >
                    <span className="text-sm text-foreground">{DISCIPLINARY_TYPE_LABELS[record.type]}</span>
                    <StatusPill
                      tone={COMMUNICATION_STATUS_TONE[record.status]}
                      icon={COMMUNICATION_STATUS_ICON[record.status]}
                      label={COMMUNICATION_STATUS_LABELS[record.status]}
                    />
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </PermissionGuard>

      {/* Contract History — HR.md §9, version-history behind Employment's flat contractType/dates above */}
      <PermissionGuard permission={PERMISSIONS.EMPLOYEES_UPDATE}>
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>{tx('Contract History')}</CardTitle>
            <div className="flex gap-2">
              {contracts?.some((c) => c.status === 'active') && (
                <Button variant="secondary" size="sm" onClick={() => navigate(`/hr/employees/${employeeId}/contracts/terminate`)}>
                  {tx('Terminate')}
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => navigate(`/hr/employees/${employeeId}/contracts/renew`)}>
                {tx('Renew')}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {contractsLoad.failure ? (
              <LoadError failure={contractsLoad.failure} onRetry={contractsLoad.retry} />
            ) : contracts === null ? (
              <ListSkeleton rows={2} />
            ) : contracts.length === 0 ? (
              <p className="text-sm text-muted-foreground">{tx('No contract history.')}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {contracts.map((contract) => (
                  <div key={contract.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3">
                    <div>
                      <p className="text-sm text-foreground">
                        {tx('v{version} · {contractType}', { version: contract.version, contractType: CONTRACT_TYPE_LABELS[contract.contractType] })}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatIsoDate(contract.contractStartDate)} – {contract.contractEndDate ? formatIsoDate(contract.contractEndDate) : tx('No end date')}
                      </p>
                      {/* §9.14 — the signing chain's state, once it has been started */}
                      {contract.signingStatus === 'pending' && (
                        <p className="text-xs text-warning">{tx('Out for signing (GM, then Director).')}</p>
                      )}
                      {contract.signingStatus === 'signed' && (
                        <p className="text-xs text-success">{tx('Signed by the GM and Director.')}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <ContractStatusBadge status={contract.status} />
                      {/* §9.14 — track/act on the signing chain once it has started. */}
                      {(contract.signingStatus === 'pending' || contract.signingStatus === 'signed') && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/hr/contracts/${contract.id}/signing`)}
                        >
                          {tx('View signing status')}
                        </Button>
                      )}
                      {/* Needs a PDF in the Contract Document card below first —
                          the callable rejects a signing request without one. */}
                      {contract.status === 'active' &&
                        contract.signingStatus !== 'pending' &&
                        contract.signingStatus !== 'signed' &&
                        contractFiles.length > 0 && (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={signingContractId === contract.id}
                            onClick={() => handleSendForSigning(contract.id)}
                          >
                            {tx('Send for signing')}
                          </Button>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </PermissionGuard>

      {/* Training — HR.md §11 */}
      <PermissionGuard anyOf={[PERMISSIONS.EMPLOYEES_UPDATE, PERMISSIONS.TRAINING_MANAGE, PERMISSIONS.TRAINING_ASSIGN]}>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>{tx('Training')}</CardTitle>
            <Button variant="secondary" size="sm" onClick={() => void handleAssignTraining()} loading={assigningTraining}>
              <GraduationCap className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {tx('Assign Training')}
            </Button>
          </CardHeader>
          <CardContent>
            {trainingAssignments.length === 0 ? (
              <p className="text-sm text-muted-foreground">{tx('No training assigned.')}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {trainingAssignments.map((assignment) => (
                  <TrainingAssignmentRow
                    key={assignment.id}
                    assignment={assignment}
                    trainingTitle={
                      trainingTitleById[assignment.topicId ?? assignment.trainingId ?? ''] ??
                      assignment.topicId ??
                      assignment.trainingId ??
                      tx('Training')
                    }
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </PermissionGuard>

      {/* Contract — a distinct, PDF-only slot alongside the generic Documents bucket below */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('Contract Document')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <PermissionGuard permission={PERMISSIONS.EMPLOYEES_UPDATE}>
            <FileUpload module="hr" resourceType="employeeContract" resourceId={employee.id} accept="application/pdf" />
          </PermissionGuard>
          <FileList files={contractFiles} />
        </CardContent>
      </Card>

      {/* Documents — HR.md §5 (ID card, NPWP, BPJS, certificates) via the generic File Storage service */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('Documents')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <PermissionGuard permission={PERMISSIONS.EMPLOYEES_UPDATE}>
            <FileUpload module="hr" resourceType="employee" resourceId={employee.id} />
          </PermissionGuard>
          <FileList files={documents} />
        </CardContent>
      </Card>

      {/* Separation details, once archived */}
      {employee.status === 'inactive' && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Separation')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label={tx('Resignation date')} value={formatIsoDate(employee.resignationDate)} />
              <Field label={tx('Last working date')} value={formatIsoDate(employee.lastWorkingDate)} />
              <Field label={tx('Reason')} value={employee.resignationReason} />
            </div>
            {showUnarchiveForm ? (
              <PermissionGuard permission={PERMISSIONS.EMPLOYEES_DELETE}>
                <div className="flex flex-col gap-3 border-t border-border pt-4">
                  <p className="text-sm text-muted-foreground">
                    {tx('Restores {fullName} to active headcount. The offboarding checklist and exit interview, if any, are left as-is.', { fullName: employee.fullName })}
                  </p>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="unarchiveReason">{tx('Reason (optional)')}</Label>
                    <Textarea
                      id="unarchiveReason"
                      value={unarchiveReason}
                      onChange={(e) => setUnarchiveReason(e.target.value)}
                    />
                  </div>
                  {unarchiveError && <ErrorMessage message={unarchiveError} />}
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setShowUnarchiveForm(false)}>
                      {tx('Cancel')}
                    </Button>
                    <Button onClick={handleUnarchive} loading={unarchiving}>
                      {tx('Confirm Reinstate')}
                    </Button>
                  </div>
                </div>
              </PermissionGuard>
            ) : (
              <div className="flex flex-wrap justify-end gap-2">
                {offboardingChecklistId && (
                  <Button variant="secondary" size="sm" onClick={() => navigate(`/hr/offboarding/${offboardingChecklistId}`)}>
                    {tx('View offboarding checklist')}
                  </Button>
                )}
                <PermissionGuard permission={PERMISSIONS.EMPLOYEES_DELETE}>
                  <Button variant="ghost" size="sm" onClick={() => setShowUnarchiveForm(true)}>
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    {tx('Unarchive employee…')}
                  </Button>
                </PermissionGuard>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Activity timeline — HR.md §13 */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('Activity')}</CardTitle>
        </CardHeader>
        <CardContent>
          {activities.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tx('No activity recorded yet.')}</p>
          ) : (
            <Timeline>
              {activities.map((activity) => (
                <TimelineItem
                  key={activity.id}
                  title={txServer(activity.description)}
                  timestamp={formatDateTime(activity.createdAt)}
                />
              ))}
            </Timeline>
          )}
        </CardContent>
      </Card>

      {/* Change history — 9.1-F07/F15, read via a callable since auditLogs blocks direct client reads */}
      <PermissionGuard permission={PERMISSIONS.EMPLOYEES_UPDATE}>
        <Card>
          <CardHeader>
            <CardTitle>{tx('Change History')}</CardTitle>
          </CardHeader>
          <CardContent>
            {auditLoad.failure ? (
              <LoadError failure={auditLoad.failure} onRetry={auditLoad.retry} />
            ) : auditEntries === null ? (
              <ListSkeleton rows={2} />
            ) : auditEntries.length === 0 ? (
              <p className="text-sm text-muted-foreground">{tx('No changes recorded yet.')}</p>
            ) : (
              <Timeline>
                {auditEntries.map((entry) => (
                  <TimelineItem key={entry.id} title={describeAuditEntry(entry)} timestamp={formatDateTime(entry.timestamp)} />
                ))}
              </Timeline>
            )}
          </CardContent>
        </Card>
      </PermissionGuard>

      {/* Archive (soft delete) — E01-US03 */}
      {employee.status === 'active' && (
        <PermissionGuard permission={PERMISSIONS.EMPLOYEES_DELETE}>
          {showArchiveForm ? (
            <Card className="border-destructive/30">
              <CardHeader>
                <CardTitle>{tx('Archive employee')}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <p className="text-sm text-muted-foreground">
                  {tx('Removes {fullName} from active headcount. The record and its history are preserved and remain visible under the Inactive filter.', { fullName: employee.fullName })}
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="resignationDate">{tx('Resignation date *')}</Label>
                    <Input
                      id="resignationDate"
                      type="date"
                      value={resignationDate}
                      onChange={(e) => setResignationDate(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="lastWorkingDate">{tx('Last working date *')}</Label>
                    <Input
                      id="lastWorkingDate"
                      type="date"
                      min={resignationDate || undefined}
                      value={lastWorkingDate}
                      onChange={(e) => setLastWorkingDate(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5 sm:col-span-2">
                    <Label htmlFor="resignationReason">{tx('Reason *')}</Label>
                    <Textarea
                      id="resignationReason"
                      value={resignationReason}
                      onChange={(e) => setResignationReason(e.target.value)}
                    />
                  </div>
                </div>
                {archiveError && <ErrorMessage message={archiveError} />}
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setShowArchiveForm(false)}>
                    {tx('Cancel')}
                  </Button>
                  <Button
                    variant="danger"
                    onClick={handleArchive}
                    disabled={!resignationDate || !resignationReason.trim() || !lastWorkingDate}
                    loading={archiving}
                  >
                    {tx('Confirm Archive')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={() => setShowArchiveForm(true)}>
                <Archive className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {tx('Archive employee…')}
              </Button>
            </div>
          )}
        </PermissionGuard>
      )}
    </div>
  )
}
