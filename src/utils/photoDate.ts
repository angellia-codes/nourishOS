const EXIF_IFD_POINTER = 0x8769
const DATE_TIME_ORIGINAL = 0x9003

/**
 * When a photo file was taken, read from the date the camera wrote into it
 * (EXIF DateTimeOriginal), e.g. "3 Dec 2026, 14:20". Null if the file has none:
 * screenshots, and photos forwarded through WhatsApp, lose it. The camera
 * records its own local time without a zone, so none is claimed here. The
 * file's modified date is deliberately not a fallback, since downloading or
 * copying a photo resets it.
 */
export async function readPhotoTakenAt(file: Blob): Promise<string | null> {
  try {
    // EXIF sits in the first segments of a JPEG, each at most 64 KB.
    return parseTakenAt(new DataView(await file.slice(0, 256 * 1024).arrayBuffer()))
  } catch {
    // A truncated or malformed header reads past the end of the buffer.
    return null
  }
}

function parseTakenAt(view: DataView): string | null {
  if (view.getUint16(0) !== 0xffd8) return null
  let offset = 2
  while (view.getUint8(offset) === 0xff) {
    const marker = view.getUint8(offset + 1)
    if (marker === 0xda) return null // Image data starts: no EXIF.
    // APP1 holding "Exif"
    if (marker === 0xe1 && view.getUint32(offset + 4) === 0x45786966) return parseTiff(view, offset + 10)
    offset += 2 + view.getUint16(offset + 2)
  }
  return null
}

function parseTiff(view: DataView, tiff: number): string | null {
  const littleEndian = view.getUint16(tiff) === 0x4949

  /** Offset of a tag's value field within one directory. */
  function findTag(directory: number, tag: number): number | null {
    const count = view.getUint16(directory, littleEndian)
    for (let i = 0; i < count; i++) {
      const entry = directory + 2 + i * 12
      if (view.getUint16(entry, littleEndian) === tag) return entry + 8
    }
    return null
  }

  const exifPointer = findTag(tiff + view.getUint32(tiff + 4, littleEndian), EXIF_IFD_POINTER)
  if (exifPointer === null) return null
  const datePointer = findTag(tiff + view.getUint32(exifPointer, littleEndian), DATE_TIME_ORIGINAL)
  if (datePointer === null) return null

  const start = tiff + view.getUint32(datePointer, littleEndian)
  let text = ''
  for (let i = 0; i < 19; i++) text += String.fromCharCode(view.getUint8(start + i))
  const match = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):\d\d$/.exec(text)
  if (!match || Number(match[1]) === 0) return null
  const [year, month, day, hour, minute] = match.slice(1).map(Number)
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day, hour, minute)))
}
