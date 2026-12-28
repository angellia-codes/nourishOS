import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, CardDescription, Textarea } from '@/components/ui'
import { DetailSkeleton, ErrorMessage, LoadError } from '@/components/shared'
import * as securityService from '@/features/security/services/securityService'
import type { CreatePatrolLogResult } from '@/features/security/services/securityService'
import { outletName } from '@/features/security/securityFormat'
import { useStampedPhotos } from '@/features/security/useStampedPhotos'
import { RecentPatrols } from '@/features/security/components/RecentPatrols'
import { RecordPhotos } from '@/features/security/components/RecordPhotos'
import { StampedPhotoField } from '@/features/security/components/StampedPhotoField'
import { ROLES, type Role } from '@/constants'
import { useLoadState, useRole, useToast } from '@/hooks'
import { getCurrentPosition, calculateDistanceMeters } from '@/utils'
import type { Checkpoint } from '@/types'
import type { GeoCoordinates } from '@/utils/geolocation'

/** Who can read every guard's patrols. Mirrors the role branch of firestore.rules `patrolLogs`. */
const PATROL_REVIEW_ROLES: Role[] = [ROLES.SECURITY, ROLES.GENERAL_MANAGER, ROLES.DIRECTOR, ROLES.SUPER_ADMIN]

export function PatrolCapturePage() {
  const { checkpointId } = useParams<{ checkpointId: string }>()
  const navigate = useNavigate()
  const toast = useToast()
  const { isAnyRole } = useRole()
  const photos = useStampedPhotos()
  const loggedPatrol = useRef<CreatePatrolLogResult | null>(null)

  const [checkpoint, setCheckpoint] = useState<Checkpoint | null>(null)
  const [loadingCheckpoint, setLoadingCheckpoint] = useState(true)
  const { failure, attempt, fail, retry } = useLoadState()

  const [location, setLocation] = useState<GeoCoordinates | null>(null)
  const [locationError, setLocationError] = useState<string | null>(null)
  const [locationLoading, setLocationLoading] = useState(true)

  const [notes, setNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!checkpointId) return
    securityService.getCheckpoint(checkpointId).then((result) => {
      setCheckpoint(result)
      setLoadingCheckpoint(false)
    }, fail)
  }, [checkpointId, attempt, fail])

  // Fetched proactively on mount so it's (hopefully) ready by the time the
  // guard finishes taking the photo — not requested for the first time at
  // submit, which would add an extra wait right when they want to be done.
  useEffect(() => {
    fetchLocation()
  }, [])

  function fetchLocation() {
    setLocationLoading(true)
    setLocationError(null)
    getCurrentPosition()
      .then(setLocation)
      .catch((err: Error) => setLocationError(err.message))
      .finally(() => setLocationLoading(false))
  }

  async function handleSubmit() {
    if (!checkpointId || photos.photos.length === 0 || !location) return

    setIsSubmitting(true)
    try {
      // Kept across retries: if only the photo upload fails, submitting again must not log a second patrol.
      loggedPatrol.current ??= await securityService.createPatrolLog({
        checkpointId,
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
        notes: notes.trim() || undefined,
      })
    } catch {
      toast.error('Failed to submit patrol. Please try again.')
      setIsSubmitting(false)
      return
    }

    const { patrolLogId, withinGeofence, distanceMeters } = loggedPatrol.current
    try {
      await photos.uploadAll('patrolLog', patrolLogId)
    } catch {
      toast.error('The patrol is logged, but the photo did not upload. Check the connection and submit again.')
      setIsSubmitting(false)
      return
    }

    if (withinGeofence) {
      toast.success('Patrol logged.')
    } else {
      toast.warning(`Patrol logged, but you're ~${distanceMeters}m from the checkpoint — flagged for review.`)
    }
    navigate('/security')
  }

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-md" />
  if (loadingCheckpoint) return <DetailSkeleton className="max-w-md" cards={2} />

  if (!checkpoint) {
    return <ErrorMessage message="Checkpoint not found." />
  }

  const distancePreview =
    location && !locationError
      ? Math.round(
          calculateDistanceMeters(location.latitude, location.longitude, checkpoint.latitude, checkpoint.longitude),
        )
      : null

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{checkpoint.name}</h1>
        {checkpoint.description && <p className="text-sm text-muted-foreground">{checkpoint.description}</p>}
      </div>

      <RecordPhotos resourceType="checkpoint" resourceId={checkpoint.id} label={`Where to stand: ${checkpoint.name}`} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
            Location
          </CardTitle>
        </CardHeader>
        <CardContent>
          {locationLoading && <p className="text-sm text-muted-foreground">Getting your location…</p>}
          {locationError && (
            <div className="flex flex-col gap-2">
              <ErrorMessage message={locationError} />
              <Button type="button" variant="secondary" size="sm" onClick={fetchLocation}>
                Try Again
              </Button>
            </div>
          )}
          {location && !locationError && (
            <p className="text-sm text-muted-foreground">
              Accuracy ±{Math.round(location.accuracy)}m
              {distancePreview !== null && (
                <>
                  {' \u00b7 '}
                  ~{distancePreview}m from checkpoint
                  {distancePreview > checkpoint.geofenceRadiusMeters && (
                    <span className="text-warning"> (outside {checkpoint.geofenceRadiusMeters}m radius)</span>
                  )}
                </>
              )}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Photo</CardTitle>
          <CardDescription>Outlet, checkpoint, location, date and time, your name and position are stamped on it automatically.</CardDescription>
        </CardHeader>
        <CardContent>
          <StampedPhotoField
            photos={photos}
            slot="patrol"
            label={checkpoint.name}
            stampLines={[
              ...(checkpoint.outletId ? [outletName(checkpoint.outletId)] : []),
              checkpoint.name,
              ...(location
                ? [
                    `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)} (±${Math.round(location.accuracy)}m)`,
                  ]
                : []),
            ]}
            max={1}
            disabled={!location || isSubmitting}
          />
          {!location && <p className="mt-2 text-xs text-muted-foreground">Waiting for your location first.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Notes</CardTitle>
          <CardDescription>Anything unusual observed. Optional.</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. broken lock, light out..."
          />
        </CardContent>
      </Card>

      <Button onClick={handleSubmit} disabled={photos.photos.length === 0 || !location || isSubmitting} loading={isSubmitting}>
        Submit Patrol
      </Button>

      {isAnyRole(PATROL_REVIEW_ROLES) && <RecentPatrols checkpointId={checkpoint.id} />}
    </div>
  )
}
