import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select, Textarea } from '@/components/ui'
import { EmptyState, FormSkeleton, LoadError } from '@/components/shared'
import { DEPARTMENTS, DEPARTMENT_ROLES, ROLES, ROLE_LABELS } from '@/constants'
import { useLoadState, useRole, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import * as jobDescriptionService from '../jobDescriptionService'
import type { Role } from '@/constants/roles'

const LIST_ROUTE = '/documents/job-descriptions'

/**
 * Add / edit / delete a job description — documents.md §5. One component for
 * both routes, the same way EmployeeFormPage serves employees/new and
 * employees/:id/edit.
 *
 * Department narrows Role via DEPARTMENT_ROLES, the same chain RegisterPage
 * uses, and the callable re-validates the pair server-side. Delete is a
 * two-step inline confirm because this design system has no Dialog primitive.
 */
export function JobDescriptionFormPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { jobDescriptionId } = useParams<{ jobDescriptionId: string }>()
  const { isRole } = useRole()
  const isSuperAdmin = isRole(ROLES.SUPER_ADMIN)
  const isEdit = Boolean(jobDescriptionId)

  const [departmentId, setDepartmentId] = useState('')
  const [roleId, setRoleId] = useState('')
  const [title, setTitle] = useState('')
  const [pdfUrl, setPdfUrl] = useState('')
  const [notes, setNotes] = useState('')

  const [loading, setLoading] = useState(isEdit)
  const [submitting, setSubmitting] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    if (!jobDescriptionId) return
    let cancelled = false

    jobDescriptionService
      .getJobDescription(jobDescriptionId)
      .then((row) => {
        if (cancelled) return
        if (!row) {
          setLoadError(tx('That job description no longer exists.'))
        } else {
          setDepartmentId(row.departmentId)
          setRoleId(row.roleId)
          setTitle(row.title)
          setPdfUrl(row.pdfUrl)
          setNotes(row.notes ?? '')
        }
        setLoading(false)
      })
      .catch((error) => {
        if (!cancelled) fail(error)
      })

    return () => {
      cancelled = true
    }
  }, [jobDescriptionId, attempt, fail])

  const roleOptions = DEPARTMENT_ROLES[departmentId] ?? []
  const canSubmit =
    departmentId !== '' && roleId !== '' && title.trim() !== '' && pdfUrl.trim() !== ''

  async function handleSubmit() {
    if (!canSubmit) return
    setSubmitting(true)
    try {
      const input = {
        departmentId,
        roleId: roleId as Role,
        title: title.trim(),
        pdfUrl: pdfUrl.trim(),
        notes: notes.trim() || null,
      }

      if (jobDescriptionId) {
        await jobDescriptionService.updateJobDescription({ ...input, jobDescriptionId })
        toast.success(tx('Job description updated.'))
      } else {
        await jobDescriptionService.createJobDescription(input)
        toast.success(tx('Job description added.'))
      }
      navigate(LIST_ROUTE)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not save. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete() {
    if (!jobDescriptionId) return
    setSubmitting(true)
    try {
      await jobDescriptionService.deleteJobDescription(jobDescriptionId)
      toast.success(tx('Job description deleted.'))
      navigate(LIST_ROUTE)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not delete. Please try again.'))
      setSubmitting(false)
    }
  }

  // The callable rejects a non-superAdmin regardless; this only saves them a
  // round trip and a form they can't submit.
  if (!isSuperAdmin) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Lock className="h-8 w-8" aria-hidden="true" />}
          title={tx('Super admin only')}
          description={tx('Only a super admin can add or edit job descriptions.')}
          action={
            <Button variant="secondary" onClick={() => navigate(LIST_ROUTE)}>
              {tx('Back to Job Descriptions')}
            </Button>
          }
        />
      </div>
    )
  }

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-2xl" />
  if (loading) return <FormSkeleton className="max-w-2xl" />

  if (loadError) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          title={tx('Not found')}
          description={loadError}
          action={
            <Button variant="secondary" onClick={() => navigate(LIST_ROUTE)}>
              {tx('Back to Job Descriptions')}
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardHeader>
        <CardTitle>{isEdit ? tx('Edit Job Description') : tx('Add Job Description')}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {tx('Link to the PDF wherever it already lives — Drive, Dropbox, or any https link. Nothing is uploaded here.')}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="jdDepartment">{tx('Department *')}</Label>
          <Select
            id="jdDepartment"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value)
              setRoleId('')
            }}
          >
            <option value="">{tx('Select a department…')}</option>
            {DEPARTMENTS.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="jdRole">{tx('Role *')}</Label>
          <Select
            id="jdRole"
            value={roleId}
            disabled={departmentId === ''}
            onChange={(e) => setRoleId(e.target.value)}
          >
            <option value="">{departmentId === '' ? tx('Select a department first') : tx('Select a role…')}</option>
            {roleOptions.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="jdTitle">{tx('Title *')}</Label>
          <Input
            id="jdTitle"
            value={title}
            maxLength={160}
            placeholder={tx('e.g. Kitchen Leader — Job Description')}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="jdPdfUrl">{tx('PDF link *')}</Label>
          <Input
            id="jdPdfUrl"
            type="url"
            value={pdfUrl}
            placeholder={tx('https://drive.google.com/file/d/…')}
            onChange={(e) => setPdfUrl(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">{tx('Must start with http:// or https://.')}</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="jdNotes">{tx('Notes')}</Label>
          <Textarea
            id="jdNotes"
            value={notes}
            maxLength={500}
            rows={3}
            placeholder={tx('Optional — revision date, who owns it, anything worth saying next to the link.')}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap justify-between gap-2">
          {isEdit ? (
            confirmingDelete ? (
              <div className="flex gap-2">
                <Button variant="danger" onClick={handleDelete} loading={submitting}>
                  {tx('Confirm delete')}
                </Button>
                <Button variant="ghost" onClick={() => setConfirmingDelete(false)} disabled={submitting}>
                  {tx('Keep')}
                </Button>
              </div>
            ) : (
              <Button variant="ghost" onClick={() => setConfirmingDelete(true)} disabled={submitting}>
                {tx('Delete')}
              </Button>
            )
          ) : (
            <span />
          )}

          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => navigate(LIST_ROUTE)} disabled={submitting}>
              {tx('Cancel')}
            </Button>
            <Button onClick={handleSubmit} disabled={!canSubmit} loading={submitting}>
              {isEdit ? tx('Save changes') : tx('Add job description')}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
