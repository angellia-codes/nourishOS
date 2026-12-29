import { useEffect, useState } from 'react'
import { ImageOff } from 'lucide-react'
import { tx, useLang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { getPosterUrl } from './improvementService'

/** A stored poster. `link` opens it full size, where the small print can be zoomed. */
export function PosterImage({ storagePath, alt, className, link = false }: { storagePath: string; alt: string; className?: string; link?: boolean }) {
  useLang()
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    setUrl(null)
    setFailed(false)
    getPosterUrl(storagePath).then(
      (next) => !cancelled && setUrl(next),
      () => !cancelled && setFailed(true),
    )
    return () => {
      cancelled = true
    }
  }, [storagePath])

  if (failed) {
    return (
      <div className={cn('flex flex-col items-center justify-center gap-1 text-xs', className)}>
        <ImageOff className="h-5 w-5" aria-hidden="true" />
        {tx('Poster unavailable')}
      </div>
    )
  }
  if (!url) return <div className={cn('animate-pulse', className)} aria-hidden="true" />
  const image = <img src={url} alt={alt} className={cn('object-contain', className)} onError={() => setFailed(true)} />
  if (!link) return image
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label={tx('Open the poster full size: {alt}', { alt })} className="contents">
      {image}
    </a>
  )
}
