import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Input,
  Label,
  MultiSelect,
  Select,
  Textarea,
} from '@/components/ui'
import { FormSkeleton, LoadError } from '@/components/shared'
import { DEPARTMENTS, OUTLETS, ROLE_LABELS, PERMISSIONS } from '@/constants'
import { NOTIFICATION_PRIORITY, type NotificationPriority, codeLabel } from '@/constants/statuses'
import { useLoadState, usePermissions, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import * as announcementService from '../announcementService'
import { ANNOUNCEMENT_CATEGORY_LABELS } from '../announcementFormat'
import type { AnnouncementCategory } from '@/types'
import type { Role } from '@/constants/roles'

const OUTLET_OPTIONS = OUTLETS.map((outlet) => ({ value: outlet.id as string, label: outlet.name }))
const DEPARTMENT_OPTIONS = DEPARTMENTS.map((department) => ({ value: department.id as string, label: department.name }))
const ROLE_OPTIONS = (Object.entries(ROLE_LABELS) as [Role, string][]).map(([value, label]) => ({ value, label }))

/** Checkbox is a bare native input, so the label wrapper lives here rather than four times below. */
function CheckOption({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
      <Checkbox checked={checked} onChange={onChange} />
      {label}
    </label>
  )
}

/**
 * communications.md §5 — create and edit. Audience is three independent
 * dimensions and an empty selection on any of them means "everyone", which is
 * why the form says so out loud rather than leaving an empty checkbox group
 * looking like an unfinished field.
 *
 * Attachments (§12) are not here: createFileMetadata needs a resourceId, so
 * files are attached from the detail page once the draft exists.
 */
export function AnnouncementFormPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { announcementId } = useParams<{ announcementId: string }>()
  const { can } = usePermissions()
  const isEdit = Boolean(announcementId)

  const canPublish = can(PERMISSIONS.ANNOUNCEMENTS_PUBLISH)
  const canBroadcast = can(PERMISSIONS.ANNOUNCEMENTS_BROADCAST)

  const [loading, setLoading] = useState(isEdit)
  const { failure, attempt, fail, retry } = useLoadState()
  const [submitting, setSubmitting] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [category, setCategory] = useState<AnnouncementCategory>('general')
  const [priority, setPriority] = useState<NotificationPriority>(NOTIFICATION_PRIORITY.MEDIUM)
  const [isPinned, setIsPinned] = useState(false)
  const [outletIds, setOutletIds] = useState<string[]>([])
  const [departmentIds, setDepartmentIds] = useState<string[]>([])
  const [roleIds, setRoleIds] = useState<Role[]>([])
  const [isPublished, setIsPublished] = useState(false)

  useEffect(() => {
    if (!announcementId) return
    let cancelled = false
    setLoading(true)

    void announcementService
      .getAnnouncement(announcementId)
      .then((row) => {
        if (cancelled) return
        if (!row) {
          toast.error(tx('That announcement no longer exists.'))
          navigate('/communications/announcements')
          return
        }
        setTitle(row.title)
        setBody(row.body)
        setCategory(row.category)
        setPriority(row.priority)
        setIsPinned(row.isPinned)
        setOutletIds(row.outletIds)
        setDepartmentIds(row.departmentIds)
        setRoleIds(row.roleIds)
        setIsPublished(row.announcementStatus === 'published')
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
  }, [announcementId, navigate, toast, attempt, fail])

  const canSubmit = title.trim() !== '' && body.trim() !== '' && !submitting

  async function handleSubmit(publishNow: boolean) {
    setSubmitting(true)
    try {
      const input = { title: title.trim(), body: body.trim(), category, priority, isPinned, outletIds, departmentIds, roleIds }

      if (announcementId) {
        await announcementService.updateAnnouncement({ ...input, announcementId })
        if (publishNow) await announcementService.publishAnnouncement(announcementId)
        toast.success(publishNow ? tx('Announcement published.') : tx('Announcement updated.'))
        navigate(`/communications/announcements/${announcementId}`)
        return
      }

      const { announcementId: newId } = await announcementService.createAnnouncement({ ...input, publishNow })
      toast.success(publishNow ? tx('Announcement published.') : tx('Draft saved.'))
      navigate(`/communications/announcements/${newId}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not save the announcement.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-2xl" />
  if (loading) return <FormSkeleton className="max-w-2xl" />

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-xl font-semibold text-foreground">
        {isEdit ? tx('Edit Announcement') : tx('New Announcement')}
      </h1>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Content')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="title">{tx('Title')}</Label>
            <Input id="title" value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="body">{tx('Content')}</Label>
            <Textarea
              id="body"
              rows={10}
              value={body}
              maxLength={8000}
              onChange={(e) => setBody(e.target.value)}
              placeholder={tx('Plain text. Line breaks are kept as written.')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="category">{tx('Category')}</Label>
              <Select
                id="category"
                value={category}
                onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
              >
                {Object.entries(ANNOUNCEMENT_CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value} disabled={value === 'emergency' && !canBroadcast}>
                    {label}
                    {value === 'emergency' ? ` ${tx('(Broadcast)')}` : ''}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="priority">{tx('Priority')}</Label>
              <Select
                id="priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as NotificationPriority)}
              >
                {Object.values(NOTIFICATION_PRIORITY).map((value) => (
                  <option key={value} value={value}>
                    {codeLabel(value)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {category === 'emergency' && (
            <p className="flex items-start gap-2 rounded-md bg-status-rejected/10 p-3 text-sm text-status-rejected">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {tx('This is a broadcast (communications.md §13). Everyone in the audience is notified immediately.')}
            </p>
          )}

          <CheckOption
            checked={isPinned}
            onChange={() => setIsPinned((pinned) => !pinned)}
            label={tx('Pin to the top of the feed')}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Audience')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {tx('Leave a group empty to reach everyone in it. All three empty means company-wide.')}
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="audienceOutlets">{tx('Outlets')}</Label>
              <MultiSelect
                id="audienceOutlets"
                options={OUTLET_OPTIONS}
                value={outletIds}
                onChange={setOutletIds}
                emptyLabel={tx('All outlets')}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="audienceDepartments">{tx('Departments')}</Label>
              <MultiSelect
                id="audienceDepartments"
                options={DEPARTMENT_OPTIONS}
                value={departmentIds}
                onChange={setDepartmentIds}
                emptyLabel={tx('All departments')}
                searchPlaceholder={tx('Search departments…')}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="audienceRoles">{tx('Roles')}</Label>
              <MultiSelect
                id="audienceRoles"
                options={ROLE_OPTIONS}
                value={roleIds}
                onChange={setRoleIds}
                emptyLabel={tx('All roles')}
                searchPlaceholder={tx('Search roles…')}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => navigate(-1)} disabled={submitting}>
          {tx('Cancel')}
        </Button>
        {!isPublished && (
          <Button variant="secondary" onClick={() => void handleSubmit(false)} disabled={!canSubmit}>
            {tx('Save draft')}
          </Button>
        )}
        {isPublished ? (
          <Button onClick={() => void handleSubmit(false)} disabled={!canSubmit}>
            {tx('Save changes')}
          </Button>
        ) : (
          canPublish && (
            <Button onClick={() => void handleSubmit(true)} disabled={!canSubmit}>
              {tx('Publish now')}
            </Button>
          )
        )}
      </div>
    </div>
  )
}
