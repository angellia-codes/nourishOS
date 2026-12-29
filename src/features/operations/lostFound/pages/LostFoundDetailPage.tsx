import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Checkbox, Input, Label, Select, Spinner, StatusPill, Textarea } from '@/components/ui'
import { DetailSkeleton, FileList, FileUpload, LoadError, PermissionGuard } from '@/components/shared'
import { toLoadFailure, useFirestoreDoc, useFirestoreQuery, useToast } from '@/hooks'
import { tx, txMap, useLang } from '@/lib/i18n'
import { where, orderBy } from '@/services/firestore'
import { COLLECTIONS, PERMISSIONS } from '@/constants'
import { formatDate } from '@/utils'
import * as lostFoundService from '../lostFoundService'
import {
  formatLostFoundDate,
  LOST_FOUND_CATEGORY_LABELS,
  LOST_FOUND_PHOTO_CLAIM,
  LOST_FOUND_PHOTO_ITEM,
  LOST_FOUND_STATUS_ICON,
  LOST_FOUND_STATUS_LABELS,
  LOST_FOUND_STATUS_TONE,
  VALUE_TIER_LABELS,
  VALUE_TIER_VARIANT,
} from '../lostFoundFormat'
import type { FileMetadata, LostFoundDisposalMethod, LostFoundItem } from '@/types'

const DISPOSAL_METHOD_LABELS: Record<LostFoundDisposalMethod, string> = txMap({
  donated: 'Donated',
  discarded: 'Discarded',
  handedToAuthorities: 'Handed to Authorities',
})

function ClaimPanel({ item, onDone }: { item: LostFoundItem; onDone: () => void }) {
  useLang()
  const toast = useToast()
  const [claimantName, setClaimantName] = useState('')
  const [claimantPhone, setClaimantPhone] = useState('')
  const [claimantEmail, setClaimantEmail] = useState('')
  const [identifyingDetailsGiven, setIdentifyingDetailsGiven] = useState('')
  const [idVerified, setIdVerified] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const requiresIdVerification = item.valueTier !== 'low'
  const canSubmit =
    claimantName.trim() !== '' &&
    (claimantPhone.trim() !== '' || claimantEmail.trim() !== '') &&
    identifyingDetailsGiven.trim() !== '' &&
    (!requiresIdVerification || idVerified)

  async function handleSubmit() {
    if (!canSubmit) return
    setSubmitting(true)
    try {
      await lostFoundService.claimLostFoundItem({
        itemId: item.id,
        claimantName,
        claimantPhone: claimantPhone.trim() || undefined,
        claimantEmail: claimantEmail.trim() || undefined,
        identifyingDetailsGiven,
        idVerified,
      })
      toast.success(tx('Item returned to claimant.'))
      onDone()
    } catch {
      toast.error(tx('Failed to record claim. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tx('Record Claim & Return')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="claimName">{tx('Claimant Name *')}</Label>
            <Input id="claimName" value={claimantName} onChange={(e) => setClaimantName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="claimPhone">{tx('Phone')}</Label>
            <Input id="claimPhone" value={claimantPhone} onChange={(e) => setClaimantPhone(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="claimEmail">{tx('Email {value}', { value: claimantPhone.trim() === '' && '*' })}</Label>
            <Input id="claimEmail" type="email" value={claimantEmail} onChange={(e) => setClaimantEmail(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="claimDetails">{tx('Identifying Details Given *')}</Label>
          <Textarea
            id="claimDetails"
            placeholder={tx('What they described before staff confirmed the match…')}
            value={identifyingDetailsGiven}
            onChange={(e) => setIdentifyingDetailsGiven(e.target.value)}
          />
        </div>
        {requiresIdVerification && (
          <label className="flex items-center gap-2 text-sm text-foreground">
            <Checkbox checked={idVerified} onChange={(e) => setIdVerified(e.target.checked)} />
            {tx('ID verified — required for {valueTier} items *', { valueTier: VALUE_TIER_LABELS[item.valueTier].toLowerCase() })}
          </label>
        )}
        <div className="flex flex-col gap-1.5">
          <Label>{tx('Handover Photo')}</Label>
          <p className="text-xs text-muted-foreground">
            {tx('The claimant with the item, or their signed receipt — attached to this item straight away.')}
          </p>
          <FileUpload
            module="operations"
            resourceType={LOST_FOUND_PHOTO_CLAIM}
            resourceId={item.id}
            accept="image/*"
            camera
          />
        </div>
        <div className="flex justify-end">
          <Button type="button" disabled={!canSubmit || submitting} onClick={handleSubmit}>
            {submitting ? <Spinner className="h-4 w-4" /> : tx('Confirm Return')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function DisposePanel({ item, onDone }: { item: LostFoundItem; onDone: () => void }) {
  useLang()
  const toast = useToast()
  const [method, setMethod] = useState<LostFoundDisposalMethod>('donated')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const today = new Date().toISOString().slice(0, 10)
  const beforeRetention = item.retentionExpiresAt > today
  const canSubmit = notes.trim() !== ''

  async function handleSubmit() {
    if (!canSubmit) return
    setSubmitting(true)
    try {
      await lostFoundService.disposeLostFoundItem({
        itemId: item.id,
        disposalMethod: method,
        disposalNotes: notes,
        overrideBeforeRetention: beforeRetention,
      })
      toast.success(tx('Item disposed.'))
      onDone()
    } catch {
      toast.error(tx('Failed to dispose item. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tx('Dispose Item')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {beforeRetention && (
          <p className="text-xs text-warning">
            {tx('Retention holds until {retentionExpiresAt} — disposing now requires a reason below.', { retentionExpiresAt: formatLostFoundDate(item.retentionExpiresAt) })}
          </p>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="disposeMethod">{tx('Method *')}</Label>
          <Select id="disposeMethod" value={method} onChange={(e) => setMethod(e.target.value as LostFoundDisposalMethod)}>
            {Object.entries(DISPOSAL_METHOD_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="disposeNotes">{tx('Notes {value}*', { value: beforeRetention && `${tx('(reason for early disposal)')} ` })}</Label>
          <Textarea id="disposeNotes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="flex justify-end">
          <Button type="button" variant="secondary" disabled={!canSubmit || submitting} onClick={handleSubmit}>
            {submitting ? <Spinner className="h-4 w-4" /> : tx('Confirm Disposal')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

export function LostFoundDetailPage() {
  useLang()
  const { itemId } = useParams<{ itemId: string }>()
  const navigate = useNavigate()

  const { data: item, loading, error, retry } = useFirestoreDoc<LostFoundItem>(COLLECTIONS.LOST_FOUND_ITEMS, itemId)
  const { data: photos } = useFirestoreQuery<FileMetadata>(
    COLLECTIONS.FILES,
    itemId
      ? [
          where('resourceType', '==', LOST_FOUND_PHOTO_ITEM),
          where('resourceId', '==', itemId),
          where('fileStatus', '==', 'available'),
          orderBy('createdAt', 'desc'),
        ]
      : [],
    [itemId],
  )
  const { data: handoverPhotos } = useFirestoreQuery<FileMetadata>(
    COLLECTIONS.FILES,
    itemId
      ? [
          where('resourceType', '==', LOST_FOUND_PHOTO_CLAIM),
          where('resourceId', '==', itemId),
          where('fileStatus', '==', 'available'),
          orderBy('createdAt', 'desc'),
        ]
      : [],
    [itemId],
  )

  const [activePanel, setActivePanel] = useState<'none' | 'claim' | 'dispose'>('none')

  if (error) return <LoadError failure={toLoadFailure(error)} onRetry={retry} className="max-w-2xl" />
  if (loading) return <DetailSkeleton className="max-w-2xl" cards={2} />

  if (!item) {
    return <p className="text-sm text-muted-foreground">{tx('Item not found.')}</p>
  }

  const canClaim = item.status === 'logged' || item.status === 'claimPending'
  const canDispose = item.status === 'logged' || item.status === 'unclaimed'

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate('/operations/lost-found')} aria-label={tx('Back')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-foreground">{item.itemDescription}</h1>
          <p className="font-mono text-xs text-muted-foreground">{item.itemNumber}</p>
        </div>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={VALUE_TIER_VARIANT[item.valueTier]}>{VALUE_TIER_LABELS[item.valueTier]}</Badge>
            <StatusPill
              tone={LOST_FOUND_STATUS_TONE[item.status]}
              icon={LOST_FOUND_STATUS_ICON[item.status]}
              label={LOST_FOUND_STATUS_LABELS[item.status]}
              pulseDot={item.status === 'claimPending'}
            />
            <Badge variant="neutral">{LOST_FOUND_CATEGORY_LABELS[item.category]}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {tx('Found at {foundLocation} on {foundAt}', { foundLocation: item.foundLocation, foundAt: formatLostFoundDate(item.foundAt) })}
          </p>
          <p className="text-sm text-muted-foreground">
            {tx('Stored: {storageLocation} · retention until {retentionExpiresAt}', { storageLocation: item.storageLocation, retentionExpiresAt: formatLostFoundDate(item.retentionExpiresAt) })}
          </p>
          {item.claimantName && (
            <p className="text-sm text-muted-foreground">
              {tx('Claimant: {claimantName}{value}', { claimantName: item.claimantName, value: item.returnedAt && ` ${tx('· returned {returnedAt}', { returnedAt: formatDate(item.returnedAt) })}` })}
            </p>
          )}
          {item.disposalMethod && <p className="text-sm text-muted-foreground">{tx('Disposal: {disposalMethod} — {disposalNotes}', { disposalMethod: DISPOSAL_METHOD_LABELS[item.disposalMethod], disposalNotes: item.disposalNotes })}</p>}

          <FileList files={photos} />
        </CardContent>
      </Card>

      {handoverPhotos.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Handover Photos')}</CardTitle>
          </CardHeader>
          <CardContent>
            <FileList files={handoverPhotos} />
          </CardContent>
        </Card>
      )}

      <PermissionGuard permission={PERMISSIONS.LOST_FOUND_MANAGE}>
        {activePanel === 'none' && (canClaim || canDispose) && (
          <div className="flex gap-2">
            {canClaim && (
              <Button type="button" variant="secondary" onClick={() => setActivePanel('claim')}>
                {tx('Record Claim & Return')}
              </Button>
            )}
            {canDispose && (
              <Button type="button" variant="ghost" onClick={() => setActivePanel('dispose')}>
                {tx('Dispose')}
              </Button>
            )}
          </div>
        )}
        {activePanel === 'claim' && <ClaimPanel item={item} onDone={() => setActivePanel('none')} />}
        {activePanel === 'dispose' && <DisposePanel item={item} onDone={() => setActivePanel('none')} />}
      </PermissionGuard>
    </div>
  )
}
