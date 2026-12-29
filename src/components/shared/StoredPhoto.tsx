import { useEffect, useState } from 'react'
import { ImageOff } from 'lucide-react'
import { tx, useLang } from '@/lib/i18n'
import { fileService } from '@/services/shared'

/** One stored, stamped photo. Opens full size, where the stamp is readable. */
export function StoredPhoto({ storagePath, alt }: { storagePath: string; alt: string }) {
  useLang()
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
    const box =
      'flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md border border-border text-xs text-muted-foreground'
    // The file is there but this browser can't draw it, such as an older HEIC or PDF upload.
    if (url) {
      return (
        <a href={url} target="_blank" rel="noopener noreferrer" className={box} aria-label={tx('Open file: {alt}', { alt })}>
          <ImageOff className="h-4 w-4" aria-hidden="true" />
          {tx('Open file')}
        </a>
      )
    }
    return (
      <div className={box}>
        <ImageOff className="h-4 w-4" aria-hidden="true" />
        {tx('Photo unavailable')}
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
