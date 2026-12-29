import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { FormSkeleton, LoadError } from '@/components/shared'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Input,
  Label,
  Select,
  Textarea,
} from '@/components/ui'
import { useLoadState, useToast } from '@/hooks'
import * as employeeService from '@/features/hr/services/employeeService'
import { tx, useLang } from '@/lib/i18n'
import * as engagementService from '../engagementService'
import { ENGAGEMENT_STATUS_LABELS } from '../engagementFormat'
import type { Employee, EngagementStatus } from '@/types'

const STATUSES: EngagementStatus[] = ['planned', 'completed', 'cancelled']

/**
 * Create or edit an Employee Engagement record — one page, branching on
 * whether an engagementId is in the URL, same shape as every other HR form.
 *
 * Participants are Employee doc ids, sourced from the employee roster (not
 * the auth-uid identity directory Task/Calendar pickers use) — most floor
 * staff, the people actually attending a company event, have no `users`
 * account, so keying off uid would silently exclude them.
 */
export function EngagementFormPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { engagementId } = useParams<{ engagementId: string }>()
  const isEdit = Boolean(engagementId)

  const [loading, setLoading] = useState(isEdit)
  const [submitting, setSubmitting] = useState(false)
  const [employees, setEmployees] = useState<Employee[]>([])
  const [participantSearch, setParticipantSearch] = useState('')

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [location, setLocation] = useState('')
  const [cost, setCost] = useState('0')
  const [status, setStatus] = useState<EngagementStatus>('planned')
  const [participantEmployeeIds, setParticipantEmployeeIds] = useState<string[]>([])
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => employeeService.subscribeToEmployees(setEmployees), [])

  useEffect(() => {
    if (!engagementId) return
    let cancelled = false
    setLoading(true)
    engagementService
      .getEngagement(engagementId)
      .then((row) => {
        if (cancelled) return
        if (!row) {
          toast.error(tx('That record no longer exists.'))
          navigate('/hr/engagement')
          return
        }
        setName(row.name)
        setDescription(row.description ?? '')
        setEventDate(row.eventDate)
        setLocation(row.location ?? '')
        setCost(String(row.cost))
        setStatus(row.status)
        setParticipantEmployeeIds(row.participantEmployeeIds)
      })
      .catch((error) => {
        if (!cancelled) fail(error)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [engagementId, navigate, toast, attempt, fail])

  const activeEmployees = useMemo(() => employees.filter((e) => e.status === 'active'), [employees])
  const filteredEmployees = useMemo(() => {
    const search = participantSearch.trim().toLowerCase()
    if (!search) return activeEmployees
    return activeEmployees.filter((e) => e.fullName.toLowerCase().includes(search))
  }, [activeEmployees, participantSearch])

  function toggleParticipant(employeeId: string) {
    setParticipantEmployeeIds((ids) =>
      ids.includes(employeeId) ? ids.filter((id) => id !== employeeId) : [...ids, employeeId],
    )
  }

  const canSubmit = name.trim() !== '' && eventDate !== '' && Number(cost) >= 0 && !submitting

  async function handleSave() {
    if (!canSubmit) return
    setSubmitting(true)
    try {
      const input = {
        name: name.trim(),
        description: description.trim() || undefined,
        eventDate,
        location: location.trim() || undefined,
        cost: Number(cost),
        participantEmployeeIds,
      }

      if (engagementId) {
        await engagementService.updateEngagement({ ...input, engagementId, status })
        toast.success(tx('Record updated.'))
        navigate(`/hr/engagement/${engagementId}`)
      } else {
        const { engagementId: newId } = await engagementService.createEngagement(input)
        toast.success(tx('Event recorded.'))
        navigate(`/hr/engagement/${newId}`)
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not save that record.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-2xl" />

  if (loading) return <FormSkeleton className="max-w-2xl" />

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardHeader>
        <CardTitle>{isEdit ? tx('Edit event') : tx('New event')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="engName">{tx('Event / activity name *')}</Label>
            <Input id="engName" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="engDate">{tx('Event date *')}</Label>
            <Input id="engDate" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="engLocation">{tx('Location')}</Label>
            <Input id="engLocation" value={location} maxLength={200} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="engCost">{tx('Cost (IDR) *')}</Label>
            <Input id="engCost" type="number" min={0} step={1} value={cost} onChange={(e) => setCost(e.target.value)} />
          </div>
          {isEdit && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="engStatus">{tx('Status')}</Label>
              <Select id="engStatus" value={status} onChange={(e) => setStatus(e.target.value as EngagementStatus)}>
                {STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {ENGAGEMENT_STATUS_LABELS[value]}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="engDescription">{tx('Description')}</Label>
          <Textarea
            id="engDescription"
            rows={3}
            value={description}
            maxLength={2000}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="engParticipantSearch">{tx('Participants ({participantEmployeeIdsCount})', { participantEmployeeIdsCount: participantEmployeeIds.length })}</Label>
          <Input
            id="engParticipantSearch"
            placeholder={tx('Search by name…')}
            value={participantSearch}
            onChange={(e) => setParticipantSearch(e.target.value)}
          />
          <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
            {filteredEmployees.map((employee) => (
              <label key={employee.id} className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                <Checkbox
                  checked={participantEmployeeIds.includes(employee.id)}
                  onChange={() => toggleParticipant(employee.id)}
                />
                <span className="truncate">{employee.fullName}</span>
              </label>
            ))}
            {filteredEmployees.length === 0 && (
              <p className="text-sm text-muted-foreground">{tx('Nobody matches that search.')}</p>
            )}
          </div>
        </div>
      </CardContent>

      <div className="flex flex-wrap justify-end gap-2 p-4 pt-0">
        <Button variant="secondary" onClick={() => navigate(-1)} disabled={submitting}>
          {tx('Cancel')}
        </Button>
        <Button onClick={() => void handleSave()} disabled={!canSubmit}>
          {isEdit ? tx('Save changes') : tx('Save event')}
        </Button>
      </div>
    </Card>
  )
}
