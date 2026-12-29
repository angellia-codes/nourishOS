import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ImageUp } from 'lucide-react'
import { Button, Card, CardContent, Input, Label, Select, Spinner, Textarea } from '@/components/ui'
import { EmptyState, FormSkeleton, LoadError } from '@/components/shared'
import { PERMISSIONS } from '@/constants'
import { useLoadState, usePermissions, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { resizeToJpeg } from '@/utils'
import { IMPROVEMENT_CATEGORIES, type DailyImprovement, type DailyImprovementFields, type ImprovementCategory } from '@/types'
import { todayWita } from '../bible/strings'
import { CATEGORY_LABELS, longDate } from './improvementFormat'
import * as improvementService from './improvementService'
import { PosterImage } from './PosterImage'

const BOOK = '/documents/one-percent-better'
const POSTER_MAX = 1600

const EMPTY: DailyImprovementFields = {
  category: 'foh',
  audience: '',
  topic: { en: '', id: '' },
  doThis: { en: '', id: '' },
  avoid: { en: '', id: '' },
  impact: { en: '', id: '' },
}

const LINES = ['topic', 'doThis', 'avoid', 'impact'] as const
type LineKey = (typeof LINES)[number]

const fieldsOf = ({ category, audience, topic, doThis, avoid, impact }: DailyImprovementFields): DailyImprovementFields => ({
  category,
  audience,
  topic,
  doThis,
  avoid,
  impact,
})

/**
 * Publish or correct one day's post (one-percent-better.md §5). A normal Basalt
 * screen. A new post is filled in from the content calendar when it has that
 * day, so HR usually only adds the poster.
 */
export function ImprovementFormPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { can } = usePermissions()
  const { date: editDate } = useParams()
  const isEdit = Boolean(editDate)

  const [date, setDate] = useState(editDate ?? todayWita())
  const [fields, setFields] = useState<DailyImprovementFields>(EMPTY)
  /** Typing stops the calendar from filling the form again when the date changes. */
  const [edited, setEdited] = useState(false)
  const [fromCalendar, setFromCalendar] = useState(false)
  /** undefined while checking the chosen day; null when it is free. */
  const [existing, setExisting] = useState<DailyImprovement | null | undefined>(undefined)
  const [poster, setPoster] = useState<{ file: File; preview: string } | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const { failure, attempt, fail, retry } = useLoadState(date)

  useEffect(() => {
    if (!date) return
    let cancelled = false
    setExisting(undefined)
    improvementService.getPost(date).then(
      (post) => {
        if (cancelled) return
        setExisting(post)
        if (isEdit && post) setFields(fieldsOf(post))
      },
      (error) => {
        if (!cancelled) fail(error)
      },
    )
    return () => {
      cancelled = true
    }
  }, [date, isEdit, attempt, fail])

  useEffect(() => {
    if (isEdit || edited || !date) return
    let cancelled = false
    void import('./contentCalendar').then(
      ({ CONTENT_CALENDAR }) => {
        if (cancelled) return
        const planned = CONTENT_CALENDAR[date]
        setFields(planned ?? EMPTY)
        setFromCalendar(Boolean(planned))
      },
      // The calendar only saves typing; the form works without it.
      () => undefined,
    )
    return () => {
      cancelled = true
    }
  }, [date, edited, isEdit])

  useEffect(() => {
    if (!poster) return
    return () => URL.revokeObjectURL(poster.preview)
  }, [poster])

  const change = (patch: Partial<DailyImprovementFields>) => {
    setEdited(true)
    setFields((prev) => ({ ...prev, ...patch }))
  }

  async function choosePoster(file: File | undefined) {
    if (!file) return
    setPreparing(true)
    try {
      const resized = await resizeToJpeg(file, POSTER_MAX)
      setPoster({ file: resized, preview: URL.createObjectURL(resized) })
    } catch {
      toast.error(tx('That picture could not be used. Choose a JPG or PNG.'))
    } finally {
      setPreparing(false)
    }
  }

  const complete =
    fields.topic.en.trim() !== '' &&
    fields.topic.id.trim() !== '' &&
    fields.doThis.en.trim() !== '' &&
    fields.avoid.en.trim() !== '' &&
    fields.impact.en.trim() !== ''
  const taken = !isEdit && Boolean(existing)
  const canSubmit = date !== '' && complete && existing !== undefined && !taken && !preparing && (isEdit || poster !== null)

  async function handleSubmit() {
    if (!canSubmit || submitting) return
    setSubmitting(true)
    try {
      const posterFileId = poster ? await improvementService.uploadPoster(date, poster.file) : undefined
      if (isEdit) {
        await improvementService.updatePost({ ...fields, date, posterFileId })
        toast.success(tx('Post updated.'))
      } else {
        const { recipientCount } = await improvementService.publishPost({ ...fields, date, posterFileId: posterFileId! })
        toast.success(tx('Published. {count} people were notified.', { count: recipientCount }))
      }
      navigate(`${BOOK}?date=${date}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Failed to save. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete() {
    setSubmitting(true)
    try {
      await improvementService.deletePost(date)
      toast.success(tx('Post removed.'))
      navigate(BOOK)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Failed to delete. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const back = (
    <Button type="button" variant="secondary" onClick={() => navigate(BOOK)}>
      {tx('Back to the book')}
    </Button>
  )
  if (!can(PERMISSIONS.DAILY_IMPROVEMENT_PUBLISH)) {
    return <EmptyState title={tx('Only HR can add posts to this book.')} action={back} />
  }
  // A failed read must not leave an empty form that would be saved over the real post.
  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-2xl" />
  if (isEdit && existing === undefined) return <FormSkeleton className="max-w-2xl" />
  if (isEdit && existing === null) return <EmptyState title={tx('That post no longer exists.')} action={back} />

  const lineLabels: Record<LineKey, string> = {
    topic: tx('Topic'),
    doThis: tx('Do'),
    avoid: tx('Don’t'),
    impact: tx('Why it matters'),
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{isEdit ? tx('Edit post') : tx('Add a 1% Better post')}</h1>
        <p className="text-sm text-muted-foreground">
          {isEdit
            ? tx('{date}. Saving a correction does not notify anyone again.', { date: longDate(date) })
            : tx('Publishing notifies everyone and puts the poster on their dashboard.')}
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 p-4">
          {!isEdit && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="post-date">{tx('Date *')}</Label>
              <Input id="post-date" type="date" value={date} max={todayWita()} onChange={(e) => setDate(e.target.value)} />
              {taken ? (
                <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-danger">
                  {tx('This day already has a post.')}
                  <button type="button" className="min-h-12 underline" onClick={() => navigate(`${BOOK}/${date}/edit`)}>
                    {tx('Edit that post')}
                  </button>
                </div>
              ) : (
                fromCalendar && <p className="text-xs text-muted-foreground">{tx('Text filled in from the content calendar. Check it, then add the poster.')}</p>
              )}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="post-poster">{isEdit ? tx('Poster') : tx('Poster *')}</Label>
            <div className="flex flex-wrap items-end gap-4">
              {poster ? (
                <img src={poster.preview} alt={tx('Poster preview')} className="h-56 rounded-md border border-border object-contain" />
              ) : (
                existing && isEdit && <PosterImage storagePath={existing.posterPath} alt={existing.topic.en} className="h-56 rounded-md border border-border" />
              )}
              <label
                htmlFor="post-poster"
                className="flex min-h-12 cursor-pointer items-center gap-2 rounded-md border border-border px-4 text-sm font-medium text-foreground focus-within:ring-2 focus-within:ring-primary hover:border-primary"
              >
                {preparing ? <Spinner className="h-4 w-4" /> : <ImageUp className="h-4 w-4" aria-hidden="true" />}
                {poster || isEdit ? tx('Change picture') : tx('Choose picture')}
                <input
                  id="post-poster"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    void choosePoster(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="post-category">{tx('Category *')}</Label>
              <Select id="post-category" value={fields.category} onChange={(e) => change({ category: e.target.value as ImprovementCategory })}>
                {IMPROVEMENT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABELS[category]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="post-audience">{tx('Role')}</Label>
              <Input id="post-audience" maxLength={80} value={fields.audience} onChange={(e) => change({ audience: e.target.value })} />
            </div>
          </div>

          {LINES.map((key) => (
            <fieldset key={key} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <legend className="mb-1.5 text-sm font-semibold text-foreground">{lineLabels[key]}</legend>
              {(['en', 'id'] as const).map((l) => {
                const id = `post-${key}-${l}`
                const required = l === 'en' || key === 'topic'
                const props = {
                  id,
                  value: fields[key][l],
                  maxLength: key === 'topic' ? 80 : 300,
                  onChange: (e: { target: { value: string } }) => change({ [key]: { ...fields[key], [l]: e.target.value } }),
                }
                return (
                  <div key={l} className="flex flex-col gap-1.5">
                    <Label htmlFor={id}>
                      {l === 'en' ? tx('English') : tx('Indonesian')}
                      {required && ' *'}
                    </Label>
                    {key === 'topic' ? <Input {...props} /> : <Textarea rows={3} {...props} />}
                  </div>
                )
              })}
            </fieldset>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-2">
            {isEdit &&
              (confirmingDelete ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">{tx('Remove this post from the book?')}</span>
                  <Button type="button" variant="danger" disabled={submitting} onClick={handleDelete}>
                    {tx('Remove')}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setConfirmingDelete(false)}>
                    {tx('Cancel')}
                  </Button>
                </div>
              ) : (
                <Button type="button" variant="ghost" onClick={() => setConfirmingDelete(true)}>
                  {tx('Remove')}
                </Button>
              ))}
            <div className="ml-auto flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={() => navigate(BOOK)}>
                {tx('Cancel')}
              </Button>
              <Button type="button" disabled={!canSubmit || submitting} onClick={handleSubmit}>
                {submitting ? <Spinner className="h-4 w-4" /> : isEdit ? tx('Save') : tx('Publish and notify everyone')}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
