import { createHash } from 'node:crypto'
import { basename, extname, normalize } from 'node:path'
import type { LocalAudioFormat } from '@shared/index'

const EXTENSION_TO_FORMAT: Readonly<Record<string, { format: LocalAudioFormat; mimeType: string }>> =
  Object.freeze({
    '.mp3': { format: 'mp3', mimeType: 'audio/mpeg' },
    '.flac': { format: 'flac', mimeType: 'audio/flac' },
    '.wav': { format: 'wav', mimeType: 'audio/wav' },
    '.m4a': { format: 'm4a', mimeType: 'audio/mp4' },
    '.ogg': { format: 'ogg', mimeType: 'audio/ogg' }
  })

export function resolveLocalAudioFormat(
  filePath: string
): { format: LocalAudioFormat; mimeType: string } | null {
  const ext = extname(filePath).toLowerCase()
  return EXTENSION_TO_FORMAT[ext] ?? null
}

export function buildLocalTrackId(filePath: string): string {
  const canonical =
    process.platform === 'win32' ? normalize(filePath).toLowerCase() : normalize(filePath)
  const hash = createHash('sha256').update('local-audio\0').update(canonical).digest('hex').slice(0, 16)
  return `local:${hash}`
}

export function parseTrackMetadataFromFilename(filePath: string): {
  readonly title: string
  readonly artists: readonly string[]
} {
  const ext = extname(filePath)
  const rawName = basename(filePath, ext).trim()
  if (!rawName) {
    return { title: 'Untitled Track', artists: [] }
  }

  // Split only once on " - " so titles containing hyphens remain intact.
  const separatorIndex = rawName.indexOf(' - ')
  if (separatorIndex > 0) {
    const candidateArtist = rawName.slice(0, separatorIndex).trim()
    const candidateTitle = rawName.slice(separatorIndex + 3).trim()
    if (candidateArtist && candidateTitle) {
      // Ignore pure numeric track-number prefixes like "01 - Track Title"
      if (!/^\d{1,3}$/.test(candidateArtist)) {
        return { title: candidateTitle, artists: [candidateArtist] }
      }
      return { title: candidateTitle, artists: [] }
    }
  }

  return { title: rawName, artists: [] }
}

export interface ByteRange {
  readonly start: number
  readonly end: number
}

/**
 * Parses single-range HTTP `Range: bytes=...` headers for instant seeking over local audio files.
 * Returns `'invalid'` when unsatisfiable, or `null` when no Range header is present.
 */
export function parseByteRangeHeader(
  rangeHeader: string | null,
  fileSize: number
): ByteRange | 'invalid' | null {
  if (!rangeHeader) {
    return null
  }
  if (fileSize <= 0) {
    return 'invalid'
  }
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim())
  if (!match) {
    return 'invalid'
  }
  const startRaw = match[1] ?? ''
  const endRaw = match[2] ?? ''

  if (startRaw === '' && endRaw === '') {
    return 'invalid'
  }

  if (startRaw === '') {
    const suffixLength = Number.parseInt(endRaw, 10)
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return 'invalid'
    }
    const start = Math.max(0, fileSize - suffixLength)
    return { start, end: fileSize - 1 }
  }

  const start = Number.parseInt(startRaw, 10)
  if (!Number.isFinite(start) || start < 0 || start >= fileSize) {
    return 'invalid'
  }

  if (endRaw === '') {
    return { start, end: fileSize - 1 }
  }

  const end = Number.parseInt(endRaw, 10)
  if (!Number.isFinite(end) || end < start) {
    return 'invalid'
  }

  return { start, end: Math.min(end, fileSize - 1) }
}
