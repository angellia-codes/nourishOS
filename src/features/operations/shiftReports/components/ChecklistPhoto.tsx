import { useEffect, useState } from 'react'
import { ImageOff } from 'lucide-react'
import { fileService } from '@/services/shared'

/** One stored checklist photo. Opens full size, where the stamp is readable. */
export function ChecklistPhoto({ storagePath, alt }: { storagePath: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    setUrl(null)
    setFailed(false)
    fileService.getFileDownloadUrl(storagePath).then(
      (next) => {
        if (!cancelled) setUrl(next)
      },
      () => {
        if (!cancelled) setFailed(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [storagePath])

  if (failed) {
    return (
      <div className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md border border-border text-xs text-muted-foreground">
        <ImageOff className="h-4 w-4" aria-hidden="true" />
        Photo unavailable
      </div>
    )
  }
  if (!url) return <div className="aspect-square w-full animate-pulse rounded-md bg-border" aria-hidden="true" />
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      <img
        src={url}
        alt={alt}
        loading="lazy"
        onError={() => setFailed(true)}
        className="aspect-square w-full rounded-md border border-border object-cover object-bottom"
      />
    </a>
  )
}
