import { createHash } from 'node:crypto'
import type { PlaybackStatus, UnifiedTrack } from '@shared/index'

export interface RawSmtcPollResponse {
  readonly active?: boolean
  readonly sourceApp?: string | null
  readonly title?: string | null
  readonly artist?: string | null
  readonly album?: string | null
  readonly status?: string | null
  readonly positionMs?: number | null
  readonly durationMs?: number | null
  readonly trackKey?: string | null
  readonly thumbnailDataUrl?: string | null
  readonly error?: string | null
}

export interface ParsedSmtcSnapshot {
  readonly sourceApp: string
  readonly sourceLabel: string
  readonly track: UnifiedTrack
  readonly status: PlaybackStatus
  readonly positionMs: number
  readonly durationMs: number
  readonly trackKey: string
  readonly thumbnailDataUrl: string | null
}

export function buildSystemMediaTrackId(
  sourceApp: string,
  artist: string,
  title: string
): string {
  const normalized = `${sourceApp.toLowerCase()}\0${artist.trim().toLowerCase()}\0${title.trim().toLowerCase()}`
  const hash = createHash('sha256').update('smtc\0').update(normalized).digest('hex').slice(0, 16)
  return `smtc:${hash}`
}

export function formatSourceAppLabel(sourceApp: string): string {
  const lower = sourceApp.toLowerCase()
  if (lower.includes('spotify')) return 'Spotify'
  if (lower.includes('applemusic') || lower.includes('apple inc')) return 'Apple Music'
  if (lower.includes('chrome')) return 'Chrome'
  if (lower.includes('msedge') || lower.includes('edge')) return 'Edge'
  if (lower.includes('firefox')) return 'Firefox'
  if (lower.includes('vlc')) return 'VLC'
  if (lower.includes('tidal')) return 'TIDAL'
  if (lower.includes('foobar')) return 'foobar2000'
  const cleaned = sourceApp.split('!').pop() ?? sourceApp
  return cleaned.replace(/\.exe$/i, '').trim() || 'Windows Media'
}

export function parseSmtcResponse(raw: RawSmtcPollResponse | null | undefined): ParsedSmtcSnapshot | null {
  if (!raw || raw.active !== true) {
    return null
  }
  const title = typeof raw.title === 'string' ? raw.title.trim() : ''
  if (!title) {
    return null
  }

  const sourceApp = typeof raw.sourceApp === 'string' ? raw.sourceApp.trim() : 'unknown'
  const artist = typeof raw.artist === 'string' ? raw.artist.trim() : ''
  const album = typeof raw.album === 'string' && raw.album.trim().length > 0 ? raw.album.trim() : null
  const statusRaw = typeof raw.status === 'string' ? raw.status.toLowerCase() : ''
  const status: PlaybackStatus = statusRaw === 'playing' ? 'playing' : 'paused'

  const durationMs =
    typeof raw.durationMs === 'number' && Number.isFinite(raw.durationMs) && raw.durationMs > 0
      ? Math.round(raw.durationMs)
      : 0
  const positionMs =
    typeof raw.positionMs === 'number' && Number.isFinite(raw.positionMs) && raw.positionMs >= 0
      ? Math.round(durationMs > 0 ? Math.min(raw.positionMs, durationMs) : raw.positionMs)
      : 0

  const trackId = buildSystemMediaTrackId(sourceApp, artist, title)
  const trackKey = typeof raw.trackKey === 'string' && raw.trackKey ? raw.trackKey : trackId
  const thumbnailDataUrl =
    typeof raw.thumbnailDataUrl === 'string' && raw.thumbnailDataUrl.startsWith('data:image/')
      ? raw.thumbnailDataUrl
      : null

  const track: UnifiedTrack = {
    id: trackId,
    source: 'system-media',
    title,
    artists: artist ? [artist] : [],
    album,
    durationMs,
    artworkUrl: thumbnailDataUrl
  }

  return {
    sourceApp,
    sourceLabel: formatSourceAppLabel(sourceApp),
    track,
    status,
    positionMs,
    durationMs,
    trackKey,
    thumbnailDataUrl
  }
}
