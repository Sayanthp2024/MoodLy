import type { PlaybackStatus, UnifiedTrack } from '@shared/index'
import { buildSystemMediaTrackId, formatSourceAppLabel } from './smtc-utils'

export const MPRIS_FIELD_SEP = '\x1f'

export interface ParsedMprisSnapshot {
  readonly sourceApp: string
  readonly sourceLabel: string
  readonly track: UnifiedTrack
  readonly status: PlaybackStatus
  readonly positionMs: number
  readonly durationMs: number
  readonly trackKey: string
  readonly artUrl: string | null
}

/**
 * Formats a clean playerctl metadata format string separated by ASCII Unit Separator (0x1F)
 * so titles, artists, and URLs containing spaces, pipes, or tabs parse unambiguously.
 */
export const PLAYERCTL_FORMAT_STRING = [
  '{{playerName}}',
  '{{status}}',
  '{{title}}',
  '{{artist}}',
  '{{album}}',
  '{{position}}',
  '{{mpris:length}}',
  '{{mpris:artUrl}}'
].join(MPRIS_FIELD_SEP)

export function formatMprisSourceLabel(playerName: string): string {
  const lower = playerName.toLowerCase()
  if (lower.includes('chromium')) return 'Chromium'
  if (lower.includes('rhythmbox')) return 'Rhythmbox'
  if (lower.includes('mpv')) return 'mpv'
  if (lower.includes('clementine')) return 'Clementine'
  if (lower.includes('strawberry')) return 'Strawberry'
  if (lower.includes('amberol')) return 'Amberol'
  return formatSourceAppLabel(playerName)
}

export function isAllowedMprisArtUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.length > 2048) {
    return false
  }
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('file://')
  )
}

export function sniffImageMimeType(bytes: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (bytes.length < 12) {
    return null
  }
  // PNG magic: 89 50 4E 47 0D 0A 1A 0A
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png'
  }
  // JPEG magic: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  // WebP magic: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  return null
}

function parseMicrosecondsToMs(raw: string | undefined): number {
  if (!raw) return 0
  const value = Number(raw.trim())
  if (!Number.isFinite(value) || value <= 0) {
    return 0
  }
  return Math.round(value / 1000)
}

export function parsePlayerctlLine(line: string): ParsedMprisSnapshot | null {
  const trimmed = line.replace(/\r?\n$/, '')
  if (!trimmed) {
    return null
  }
  const parts = trimmed.split(MPRIS_FIELD_SEP)
  if (parts.length < 7) {
    return null
  }

  const playerName = (parts[0] ?? '').trim()
  const rawStatus = (parts[1] ?? '').trim().toLowerCase()
  const title = (parts[2] ?? '').trim()
  const artist = (parts[3] ?? '').trim()
  const albumRaw = (parts[4] ?? '').trim()
  const positionUs = parts[5]
  const lengthUs = parts[6]
  const rawArtUrl = (parts[7] ?? '').trim()

  if (!playerName || !title || rawStatus === 'stopped') {
    return null
  }

  const status: PlaybackStatus = rawStatus === 'playing' ? 'playing' : 'paused'
  const durationMs = parseMicrosecondsToMs(lengthUs)
  const rawPosMs = parseMicrosecondsToMs(positionUs)
  const positionMs = durationMs > 0 ? Math.min(rawPosMs, durationMs) : rawPosMs
  const sourceApp = `mpris:${playerName.toLowerCase()}`
  const trackId = buildSystemMediaTrackId(sourceApp, artist, title)
  const artUrl = isAllowedMprisArtUrl(rawArtUrl) ? rawArtUrl : null

  const track: UnifiedTrack = {
    id: trackId,
    source: 'system-media',
    title,
    artists: artist ? [artist] : [],
    album: albumRaw.length > 0 ? albumRaw : null,
    durationMs,
    artworkUrl: null
  }

  return {
    sourceApp,
    sourceLabel: formatMprisSourceLabel(playerName),
    track,
    status,
    positionMs,
    durationMs,
    trackKey: trackId,
    artUrl
  }
}

/**
 * Selects the best active MPRIS session: prefers `playing` over `paused`,
 * then prefers Spotify as a tie-breaker to match desktop listening habits.
 */
export function selectPreferredMprisSnapshot(output: string): ParsedMprisSnapshot | null {
  const candidates: ParsedMprisSnapshot[] = []
  for (const line of output.split(/\r?\n/)) {
    const parsed = parsePlayerctlLine(line)
    if (parsed) {
      candidates.push(parsed)
    }
  }
  if (candidates.length === 0) {
    return null
  }

  candidates.sort((a, b) => {
    const playingScoreA = a.status === 'playing' ? 2 : 0
    const playingScoreB = b.status === 'playing' ? 2 : 0
    if (playingScoreA !== playingScoreB) {
      return playingScoreB - playingScoreA
    }
    const spotifyA = a.sourceApp.includes('spotify') ? 1 : 0
    const spotifyB = b.sourceApp.includes('spotify') ? 1 : 0
    return spotifyB - spotifyA
  })

  return candidates[0] ?? null
}
