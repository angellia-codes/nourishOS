import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select, Textarea } from '@/components/ui'
import { ErrorMessage, FormSkeleton, LoadError } from '@/components/shared'
import { useLoadState, useToast } from '@/hooks'
import { OUTLETS, DEPARTMENTS, OUTLET_DEPARTMENTS, optionsFor, type OrgOption } from '@/constants'
import { POSITION_LABELS, positionsFor, type PositionId } from '@/constants/positions'
import {
  BLOOD_TYPE,
  BLOOD_TYPE_LABELS,
  CONTRACT_TYPE,
  CONTRACT_TYPE_LABELS,
  DISCIPLINARY_TYPE,
  DISCIPLINARY_TYPE_LABELS,
  EMERGENCY_CONTACT_RELATIONSHIP_LABELS,
  EMPLOYMENT_STATUS,
  EMPLOYMENT_STATUS_LABELS,
  GENDERS,
  MARITAL_STATUS,
  MARITAL_STATUS_LABELS,
  PROBATION_STATUS,
  PROBATION_STATUS_LABELS,
  RELIGION,
  RELIGION_LABELS,
  TAX_STATUS,
  TAX_STATUS_LABELS,
  TSHIRT_SIZE,
  TSHIRT_SIZE_LABELS,
  type BloodType,
  type ContractType,
  type DisciplinaryType,
  type EmergencyContactRelationship,
  type EmploymentStatus,
  type Gender,
  type MaritalStatus,
  type ProbationStatus,
  type Religion,
  type TaxStatus,
  type TshirtSize,
} from '@/constants/hr'
import * as employeeService from '@/features/hr/services/employeeService'
import { getCandidate } from '@/features/recruitment/recruitmentService'
import { tx, useLang } from '@/lib/i18n'
import { ApiError } from '@/services/api'
import type { Employee } from '@/types'

interface EmployeeFormState {
  fullName: string
  gender: Gender
  birthDate: string
  birthPlace: string
  bloodType: BloodType | ''
  maritalStatus: MaritalStatus | ''
  tshirtSize: TshirtSize | ''
  nationalId: string
  taxNumber: string
  religion: Religion | ''
  phone: string
  email: string
  permanentAddress: string
  domicileAddress: string
  emergencyContactName: string
  emergencyContactPhone: string
  emergencyContactAddress: string
  emergencyContactRelationship: EmergencyContactRelationship | ''
  emergencyContactRelationshipOther: string
  motherName: string
  bpjsTk: string
  bpjsKesehatan: string
  personalTaxStatus: TaxStatus | ''
  position: string
  departmentId: string
  outletId: string
  employmentStatus: EmploymentStatus
  joinDate: string
  probationMonths: string
  /** Edit-only — a new hire always starts 'pending' server-side, so this isn't offered on create. */
  probationStatus: ProbationStatus | ''
  contractType: ContractType
  contractStartDate: string
  contractEndDate: string
  disciplinaryType: DisciplinaryType | ''
  disciplinaryStartPeriod: string
  disciplinaryEndPeriod: string
  recognitionType: string
  recognitionPeriod: string
}

const EMPTY_FORM: EmployeeFormState = {
  fullName: '',
  gender: 'male',
  birthDate: '',
  birthPlace: '',
  bloodType: '',
  maritalStatus: '',
  tshirtSize: '',
  nationalId: '',
  taxNumber: '',
  religion: '',
  phone: '',
  email: '',
  permanentAddress: '',
  domicileAddress: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  emergencyContactAddress: '',
  emergencyContactRelationship: '',
  emergencyContactRelationshipOther: '',
  motherName: '',
  bpjsTk: '',
  bpjsKesehatan: '',
  personalTaxStatus: '',
  position: '',
  departmentId: '',
  outletId: '',
  employmentStatus: EMPLOYMENT_STATUS.FIXED_TERM,
  joinDate: '',
  probationMonths: '3',
  probationStatus: '',
  contractType: 'fixedTerm',
  contractStartDate: '',
  contractEndDate: '',
  disciplinaryType: '',
  disciplinaryStartPeriod: '',
  disciplinaryEndPeriod: '',
  recognitionType: '',
  recognitionPeriod: '',
}

function toFormState(employee: Employee): EmployeeFormState {
  return {
    fullName: employee.fullName,
    gender: employee.gender,
    birthDate: employee.birthDate,
    birthPlace: employee.birthPlace ?? '',
    bloodType: (employee.bloodType as BloodType | undefined) ?? '',
    maritalStatus: (employee.maritalStatus as MaritalStatus | undefined) ?? '',
    tshirtSize: (employee.tshirtSize as TshirtSize | undefined) ?? '',
    nationalId: employee.nationalId ?? '',
    taxNumber: employee.taxNumber ?? '',
    religion: (employee.religion as Religion | undefined) ?? '',
    phone: employee.phone,
    email: employee.email,
    permanentAddress: employee.permanentAddress ?? '',
    domicileAddress: employee.domicileAddress ?? '',
    emergencyContactName: employee.emergencyContactName ?? '',
    emergencyContactPhone: employee.emergencyContactPhone ?? '',
    emergencyContactAddress: employee.emergencyContactAddress ?? '',
    emergencyContactRelationship: (employee.emergencyContactRelationship as EmergencyContactRelationship | undefined) ?? '',
    emergencyContactRelationshipOther: employee.emergencyContactRelationshipOther ?? '',
    motherName: employee.motherName ?? '',
    bpjsTk: employee.bpjsTk ?? '',
    bpjsKesehatan: employee.bpjsKesehatan ?? '',
    personalTaxStatus: (employee.personalTaxStatus as TaxStatus | undefined) ?? '',
    position: employee.position,
    departmentId: employee.departmentId,
    outletId: employee.outletId,
    employmentStatus: employee.employmentStatus,
    joinDate: employee.joinDate,
    probationMonths: String(employee.probationMonths),
    probationStatus: (employee.probationStatus as ProbationStatus | undefined) ?? '',
    contractType: employee.contractType,
    contractStartDate: employee.contractStartDate ?? '',
    contractEndDate: employee.contractEndDate ?? '',
    disciplinaryType: employee.disciplinaryType ?? '',
    disciplinaryStartPeriod: employee.disciplinaryStartPeriod ?? '',
    disciplinaryEndPeriod: employee.disciplinaryEndPeriod ?? '',
    recognitionType: employee.recognitionType ?? '',
    recognitionPeriod: employee.recognitionPeriod ?? '',
  }
}

/**
 * Create + edit form for the Employee Database (HR.md §5). Client checks
 * only completeness for immediate feedback — uniqueness, date rules, and
 * the employee-number sequence are enforced by the Cloud Functions.
 */
export function EmployeeFormPage() {
  const lang = useLang()
  const { employeeId } = useParams<{ employeeId: string }>()
  const isEdit = Boolean(employeeId)
  const navigate = useNavigate()
  const toast = useToast()
  const [searchParams] = useSearchParams()
  // Opened from an onboarding checklist: prefill what recruitment already knows
  // and link the two records on save. Everything an employee record needs and a
  // candidate record doesn't have (birth date, NIK, contract terms) is still
  // typed here — which is exactly why hiring doesn't create the employee itself.
  const candidateId = searchParams.get('candidateId')

  const [form, setForm] = useState<EmployeeFormState>(EMPTY_FORM)
  const [loading, setLoading] = useState(isEdit)
  const [notFound, setNotFound] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    if (!employeeId) return
    let cancelled = false
    employeeService
      .getEmployee(employeeId)
      .then((employee) => {
        if (cancelled) return
        if (!employee) {
          setNotFound(true)
        } else {
          setForm(toFormState(employee))
        }
        setLoading(false)
      })
      .catch((error) => {
        if (!cancelled) fail(error)
      })
    return () => {
      cancelled = true
    }
  }, [employeeId, attempt, fail])

  useEffect(() => {
    if (!candidateId || employeeId) return
    let cancelled = false
    getCandidate(candidateId).then((candidate) => {
      if (cancelled || !candidate) return
      // A candidate who applied through the portal already answered most of
      // this in F010 (employment-application-form.md §4) — prefill from the
      // application form so the hire is a review, not a retype. What stays
      // empty is what only HR decides: contract type, probation, manager.
      const personal = candidate.applicationForm?.personalData
      const address = candidate.applicationForm?.address
      setForm((prev) => ({
        ...prev,
        fullName: personal?.fullName || candidate.fullName,
        phone: personal?.phone || candidate.phone,
        email: personal?.email || candidate.email || '',
        position: candidate.positionApplied,
        departmentId: candidate.departmentId ?? prev.departmentId,
        outletId: candidate.outletId ?? prev.outletId,
        joinDate: candidate.joinDate ?? prev.joinDate,
        gender: personal?.gender ?? prev.gender,
        birthDate: personal?.dateOfBirth ?? prev.birthDate,
        permanentAddress: address?.permanentAddress || prev.permanentAddress,
        domicileAddress: address?.domicileAddress || prev.domicileAddress,
      }))
    })
    return () => {
      cancelled = true
    }
  }, [candidateId, employeeId])

  function set<K extends keyof EmployeeFormState>(key: K) {
    return (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((prev) => ({ ...prev, [key]: e.target.value }))
  }

  // A legacy record's stored outlet/department might not be in the org chart
  // (these were free-text fields before this dropdown existed) — keep it
  // selectable rather than silently blanking a value the form can't
  // otherwise represent.
  const outletOptions: OrgOption[] = useMemo(() => {
    if (form.outletId && !OUTLETS.some((o) => o.id === form.outletId)) {
      return [...OUTLETS, { id: form.outletId, name: tx('{value} (legacy)', { value: form.outletId }) }]
    }
    return [...OUTLETS]
  }, [form.outletId, lang])

  const departmentOptions: OrgOption[] = useMemo(() => {
    const opts = optionsFor(OUTLET_DEPARTMENTS[form.outletId] ?? [], DEPARTMENTS)
    if (form.departmentId && !opts.some((d) => d.id === form.departmentId)) {
      const legacy = DEPARTMENTS.find((d) => d.id === form.departmentId)
      return [...opts, legacy ?? { id: form.departmentId, name: tx('{value} (legacy)', { value: form.departmentId }) }]
    }
    return opts
  }, [form.outletId, form.departmentId, lang])

  // position was a free-text field before this revision — same legacy
  // fallback shape as outletOptions/departmentOptions/religionOptions, so an
  // existing value that predates the catalog (or came from a candidate's
  // free-text positionApplied) stays selectable rather than silently blanking.
  const positionOptions: { id: string; name: string }[] = useMemo(() => {
    const ids = positionsFor(form.outletId, form.departmentId)
    const base = ids.map((id) => ({ id, name: POSITION_LABELS[id] }))
    if (form.position && !ids.includes(form.position as PositionId)) {
      return [...base, { id: form.position, name: tx('{value} (legacy)', { value: form.position }) }]
    }
    return base
  }, [form.outletId, form.departmentId, form.position, lang])

  // religion was a free-text field before this revision — a legacy value
  // that doesn't match the enum stays selectable rather than silently
  // blanking, same fallback shape as outletOptions above.
  const religionOptions: { id: Religion | string; name: string }[] = useMemo(() => {
    const base = Object.values(RELIGION).map((value) => ({ id: value, name: RELIGION_LABELS[value] }))
    if (form.religion && !Object.values(RELIGION).includes(form.religion)) {
      return [...base, { id: form.religion, name: tx('{value} (legacy)', { value: form.religion }) }]
    }
    return base
  }, [form.religion, lang])

  const requiredFilled =
    form.fullName.trim() &&
    form.birthDate &&
    form.phone.trim() &&
    form.email.trim() &&
    form.position.trim() &&
    form.departmentId.trim() &&
    form.outletId.trim() &&
    form.joinDate &&
    (form.contractType !== 'fixedTerm' || form.contractEndDate)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!requiredFilled || submitting) return
    setSubmitting(true)
    setSubmitError(null)

    const payload: employeeService.CreateEmployeeInput = {
      fullName: form.fullName.trim(),
      gender: form.gender,
      birthDate: form.birthDate,
      birthPlace: form.birthPlace.trim() || undefined,
      bloodType: form.bloodType || undefined,
      maritalStatus: form.maritalStatus || undefined,
      tshirtSize: form.tshirtSize || undefined,
      nationalId: form.nationalId.trim() || undefined,
      taxNumber: form.taxNumber.trim() || undefined,
      religion: form.religion || undefined,
      phone: form.phone.trim(),
      email: form.email.trim(),
      permanentAddress: form.permanentAddress.trim() || undefined,
      domicileAddress: form.domicileAddress.trim() || undefined,
      emergencyContactName: form.emergencyContactName.trim() || undefined,
      emergencyContactPhone: form.emergencyContactPhone.trim() || undefined,
      emergencyContactAddress: form.emergencyContactAddress.trim() || undefined,
      emergencyContactRelationship: form.emergencyContactRelationship || undefined,
      // Only meaningful alongside "other"; sending it otherwise would leave a
      // stale note on a record whose relationship has since been named.
      emergencyContactRelationshipOther:
        form.emergencyContactRelationship === 'other'
          ? form.emergencyContactRelationshipOther.trim() || undefined
          : undefined,
      motherName: form.motherName.trim() || undefined,
      bpjsTk: form.bpjsTk.trim() || undefined,
      bpjsKesehatan: form.bpjsKesehatan.trim() || undefined,
      personalTaxStatus: form.personalTaxStatus || undefined,
      position: form.position.trim(),
      departmentId: form.departmentId.trim(),
      outletId: form.outletId.trim(),
      employmentStatus: form.employmentStatus,
      joinDate: form.joinDate,
      probationMonths: Number(form.probationMonths) || 0,
      contractType: form.contractType,
      contractStartDate: form.contractStartDate || undefined,
      contractEndDate: form.contractEndDate || undefined,
      disciplinaryType: form.disciplinaryType || undefined,
      disciplinaryStartPeriod: form.disciplinaryStartPeriod || undefined,
      disciplinaryEndPeriod: form.disciplinaryEndPeriod || undefined,
      recognitionType: form.recognitionType.trim() || undefined,
      recognitionPeriod: form.recognitionPeriod || undefined,
      candidateId: candidateId ?? undefined,
    }

    try {
      if (isEdit && employeeId) {
        await employeeService.updateEmployee(employeeId, {
          ...payload,
          probationStatus: form.probationStatus || undefined,
        })
        toast.success(tx('Employee updated.'))
        navigate(`/hr/employees/${employeeId}`)
      } else {
        const result = await employeeService.createEmployee(payload)
        toast.success(tx('Employee created ({employeeNumber}).', { employeeNumber: result.employeeNumber }))
        navigate(`/hr/employees/${result.employeeId}`)
      }
    } catch (error) {
      setSubmitError(error instanceof ApiError ? error.message : tx('Something went wrong. Please try again.'))
      setSubmitting(false)
    }
  }

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-2xl" />

  if (loading) return <FormSkeleton className="max-w-2xl" fields={8} />

  if (notFound) {
    return <ErrorMessage message={tx('Employee not found.')} />
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate(-1)} aria-label={tx('Back')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-foreground">{isEdit ? tx('Edit Employee') : tx('Add Employee')}</h1>
          <p className="text-sm text-muted-foreground">
            {isEdit
              ? tx('The employee number cannot be changed.')
              : tx('The employee number is assigned automatically on save.')}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Personal')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fullName">{tx('Full name *')}</Label>
            <Input id="fullName" value={form.fullName} onChange={set('fullName')} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="gender">{tx('Gender *')}</Label>
            <Select id="gender" value={form.gender} onChange={set('gender')}>
              {Object.values(GENDERS).map((gender) => (
                <option key={gender} value={gender}>
                  {gender === 'male' ? tx('Male') : tx('Female')}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="birthDate">{tx('Birth date *')}</Label>
            <Input id="birthDate" type="date" value={form.birthDate} onChange={set('birthDate')} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="birthPlace">{tx('Place of birth')}</Label>
            <Input id="birthPlace" value={form.birthPlace} onChange={set('birthPlace')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="motherName">{tx("Mother's name")}</Label>
            <Input id="motherName" value={form.motherName} onChange={set('motherName')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nationalId">{tx('National ID (NIK)')}</Label>
            <Input id="nationalId" value={form.nationalId} onChange={set('nationalId')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="taxNumber">{tx('Tax number (NPWP)')}</Label>
            <Input id="taxNumber" value={form.taxNumber} onChange={set('taxNumber')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="personalTaxStatus">{tx('Tax status (PPh21)')}</Label>
            <Select id="personalTaxStatus" value={form.personalTaxStatus} onChange={set('personalTaxStatus')}>
              <option value="">{tx('Select a tax status…')}</option>
              {Object.values(TAX_STATUS).map((value) => (
                <option key={value} value={value}>
                  {TAX_STATUS_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="religion">{tx('Religion')}</Label>
            <Select id="religion" value={form.religion} onChange={set('religion')}>
              <option value="">{tx('Select a religion…')}</option>
              {religionOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="maritalStatus">{tx('Marital status')}</Label>
            <Select id="maritalStatus" value={form.maritalStatus} onChange={set('maritalStatus')}>
              <option value="">{tx('Select a marital status…')}</option>
              {Object.values(MARITAL_STATUS).map((value) => (
                <option key={value} value={value}>
                  {MARITAL_STATUS_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bloodType">{tx('Blood type')}</Label>
            <Select id="bloodType" value={form.bloodType} onChange={set('bloodType')}>
              <option value="">{tx('Select a blood type…')}</option>
              {Object.values(BLOOD_TYPE).map((value) => (
                <option key={value} value={value}>
                  {BLOOD_TYPE_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tshirtSize">{tx('T-shirt size')}</Label>
            <Select id="tshirtSize" value={form.tshirtSize} onChange={set('tshirtSize')}>
              <option value="">{tx('Select a size…')}</option>
              {Object.values(TSHIRT_SIZE).map((value) => (
                <option key={value} value={value}>
                  {TSHIRT_SIZE_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bpjsTk">{tx('BPJS Ketenagakerjaan')}</Label>
            <Input id="bpjsTk" value={form.bpjsTk} onChange={set('bpjsTk')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bpjsKesehatan">{tx('BPJS Kesehatan')}</Label>
            <Input id="bpjsKesehatan" value={form.bpjsKesehatan} onChange={set('bpjsKesehatan')} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Contact')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="phone">{tx('Phone *')}</Label>
            <Input id="phone" type="tel" value={form.phone} onChange={set('phone')} placeholder="62812…" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">{tx('Email *')}</Label>
            <Input id="email" type="email" value={form.email} onChange={set('email')} required />
          </div>
          {/* HR_OPERATIONS.md §12.1 — the KTP address vs. the current residence.
              The old general-purpose `address` field is no longer collected here
              (2026-08-31) — existing records keep whatever value they had, shown
              on the profile's Contact card, but the form no longer edits it. */}
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="permanentAddress">{tx('Permanent address (KTP)')}</Label>
            <Textarea id="permanentAddress" value={form.permanentAddress} onChange={set('permanentAddress')} />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="domicileAddress">{tx('Domicile address')}</Label>
            <Textarea id="domicileAddress" value={form.domicileAddress} onChange={set('domicileAddress')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emergencyContactName">{tx('Emergency contact name')}</Label>
            <Input id="emergencyContactName" value={form.emergencyContactName} onChange={set('emergencyContactName')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emergencyContactPhone">{tx('Emergency contact phone')}</Label>
            <Input
              id="emergencyContactPhone"
              type="tel"
              value={form.emergencyContactPhone}
              onChange={set('emergencyContactPhone')}
            />
          </div>
          {/* welcome-portal.md §4.2 — normally filled in by the hire themselves
              through the welcome link; editable here so HR can correct it at
              verification, and so a hire who predates the portal is not stuck. */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emergencyContactRelationship">{tx('Emergency contact relationship')}</Label>
            <Select
              id="emergencyContactRelationship"
              value={form.emergencyContactRelationship}
              onChange={set('emergencyContactRelationship')}
            >
              <option value="">{tx('Not set')}</option>
              {Object.entries(EMERGENCY_CONTACT_RELATIONSHIP_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          {form.emergencyContactRelationship === 'other' ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="emergencyContactRelationshipOther">{tx('Relationship (please specify)')}</Label>
              <Input
                id="emergencyContactRelationshipOther"
                value={form.emergencyContactRelationshipOther}
                onChange={set('emergencyContactRelationshipOther')}
              />
            </div>
          ) : null}
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="emergencyContactAddress">{tx('Emergency contact address')}</Label>
            <Textarea
              id="emergencyContactAddress"
              rows={2}
              value={form.emergencyContactAddress}
              onChange={set('emergencyContactAddress')}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Employment')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="employmentStatus">{tx('Employment status *')}</Label>
            <Select id="employmentStatus" value={form.employmentStatus} onChange={set('employmentStatus')}>
              {Object.values(EMPLOYMENT_STATUS).map((value) => (
                <option key={value} value={value}>
                  {EMPLOYMENT_STATUS_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="outletId">{tx('Outlet *')}</Label>
            <Select
              id="outletId"
              value={form.outletId}
              onChange={(e) => setForm((prev) => ({ ...prev, outletId: e.target.value, departmentId: '', position: '' }))}
            >
              <option value="">{tx('Select an outlet…')}</option>
              {outletOptions.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="departmentId">{tx('Department *')}</Label>
            <Select
              id="departmentId"
              value={form.departmentId}
              disabled={form.outletId === ''}
              onChange={(e) => setForm((prev) => ({ ...prev, departmentId: e.target.value, position: '' }))}
            >
              <option value="">{form.outletId === '' ? tx('Select an outlet first') : tx('Select a department…')}</option>
              {departmentOptions.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="position">{tx('Position *')}</Label>
            <Select id="position" value={form.position} disabled={form.departmentId === ''} onChange={set('position')}>
              <option value="">{form.departmentId === '' ? tx('Select a department first') : tx('Select a position…')}</option>
              {positionOptions.map((position) => (
                <option key={position.id} value={position.id}>
                  {position.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="joinDate">{tx('Join date *')}</Label>
            <Input id="joinDate" type="date" value={form.joinDate} onChange={set('joinDate')} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="probationMonths">{tx('Probation (months)')}</Label>
            <Input
              id="probationMonths"
              type="number"
              min={0}
              max={12}
              value={form.probationMonths}
              onChange={set('probationMonths')}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Contract')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="contractType">{tx('Contract type *')}</Label>
            <Select id="contractType" value={form.contractType} onChange={set('contractType')}>
              {Object.values(CONTRACT_TYPE).map((value) => (
                <option key={value} value={value}>
                  {CONTRACT_TYPE_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="contractStartDate">{tx('Contract start')}</Label>
            <Input id="contractStartDate" type="date" value={form.contractStartDate} onChange={set('contractStartDate')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="contractEndDate">
              {tx('Contract end {value}', { value: form.contractType === 'fixedTerm' ? '*' : '' })}
            </Label>
            <Input id="contractEndDate" type="date" value={form.contractEndDate} onChange={set('contractEndDate')} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Disciplinary & Recognition')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="disciplinaryType">{tx('Disciplinary action')}</Label>
            <Select id="disciplinaryType" value={form.disciplinaryType} onChange={set('disciplinaryType')}>
              <option value="">{tx('None')}</option>
              {Object.values(DISCIPLINARY_TYPE).map((value) => (
                <option key={value} value={value}>
                  {DISCIPLINARY_TYPE_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>
          <div />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="disciplinaryStartPeriod">{tx('Disciplinary period start')}</Label>
            <Input
              id="disciplinaryStartPeriod"
              type="date"
              value={form.disciplinaryStartPeriod}
              onChange={set('disciplinaryStartPeriod')}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="disciplinaryEndPeriod">{tx('Disciplinary period end')}</Label>
            <Input
              id="disciplinaryEndPeriod"
              type="date"
              value={form.disciplinaryEndPeriod}
              onChange={set('disciplinaryEndPeriod')}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recognitionType">{tx('Recognition')}</Label>
            <Input id="recognitionType" value={form.recognitionType} onChange={set('recognitionType')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recognitionPeriod">{tx('Recognition period')}</Label>
            <Input id="recognitionPeriod" type="date" value={form.recognitionPeriod} onChange={set('recognitionPeriod')} />
          </div>
        </CardContent>
      </Card>

      {submitError && <ErrorMessage message={submitError} />}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => navigate(-1)}>
          {tx('Cancel')}
        </Button>
        <Button type="submit" disabled={!requiredFilled} loading={submitting}>
          {isEdit ? tx('Save Changes') : tx('Create Employee')}
        </Button>
      </div>
    </form>
  )
}
