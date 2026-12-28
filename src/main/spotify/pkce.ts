import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { SPOTIFY_REDIRECT_PATH, type PlaybackStatus, type UnifiedTrack } from '@shared/index'

export const SPOTIFY_AUTHORIZE_ENDPOINT = 'https://accounts.spotify.com/authorize'
export const SPOTIFY_TOKEN_ENDPOINT = 'https://accounts.spotify.com/api/token'
export const SPOTIFY_API_BASE = 'https://api.spotify.com/v1'

export const SPOTIFY_SCOPES = Object.freeze([
  'user-read-private',
  'user-read-playback-state',
  'user-read-currently-playing',
  'user-modify-playback-state'
] as const)

function toBase64Url(buffer: Buffer): string {
  return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function generateCodeVerifier(): string {
  // 64 bytes -> 86 base64url chars (RFC 7636 requires 43–128 chars).
  return toBase64Url(randomBytes(64))
}

export function computeCodeChallenge(verifier: string): string {
  return toBase64Url(createHash('sha256').update(verifier, 'ascii').digest())
}

export function generateStateToken(): string {
  return toBase64Url(randomBytes(24))
}

export function verifyOAuthState(expected: string, received: string | null): boolean {
  if (!expected || !received) {
    return false
  }
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(received, 'utf8')
  if (a.length !== b.length) {
    return false
  }
  return timingSafeEqual(a, b)
}

export function buildSpotifyRedirectUri(port: number): string {
  // Spotify requires explicit IPv4/IPv6 loopback IP (`localhost` is disallowed).
  return `http://127.0.0.1:${port}${SPOTIFY_REDIRECT_PATH}`
}

export function buildSpotifyAuthorizeUrl(params: {
  readonly clientId: string
  readonly redirectUri: string
  readonly codeChallenge: string
  readonly state: string
}): string {
  const url = new URL(SPOTIFY_AUTHORIZE_ENDPOINT)
  url.searchParams.set('client_id', params.clientId)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('redirect_uri', params.redirectUri)
  url.searchParams.set('code_challenge_method', 'S256')
  url.searchParams.set('code_challenge', params.codeChallenge)
  url.searchParams.set('state', params.state)
  url.searchParams.set('scope', SPOTIFY_SCOPES.join(' '))
  return url.toString()
}

export function isAllowedSpotifyArtworkUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'https:') {
      return false
    }
    const host = parsed.hostname.toLowerCase()
    return (
      host === 'i.scdn.co' ||
      host === 'mosaic.scdn.co' ||
      host.endsWith('.scdn.co') ||
      host.endsWith('.spotifycdn.com')
    )
  } catch {
    return false
  }
}

export interface ParsedSpotifyPlayback {
  readonly track: UnifiedTrack
  readonly status: PlaybackStatus
  readonly positionMs: number
  readonly durationMs: number
  readonly deviceName: string | null
  readonly volume: number | null
  readonly artworkSourceUrl: string | null
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/**
 * Safely parses Spotify's `GET /v1/me/player` or `/v1/me/player/currently-playing` JSON payload.
 * Returns `null` when nothing is playing or the active item is not a track (e.g. ad/unsupported item).
 */
export function parseSpotifyCurrentlyPlaying(payload: unknown): ParsedSpotifyPlayback | null {
  const root = asRecord(payload)
  if (!root) {
    return null
  }

  const item = asRecord(root['item'])
  if (!item) {
    return null
  }

  const itemType = item['type']
  if (itemType !== 'track') {
    return null
  }

  const spotifyId = typeof item['id'] === 'string' && item['id'].trim().length > 0 ? item['id'].trim() : null
  const title = typeof item['name'] === 'string' && item['name'].trim().length > 0 ? item['name'].trim() : null
  if (!spotifyId || !title) {
    return null
  }

  const rawArtists = Array.isArray(item['artists']) ? item['artists'] : []
  const artists: string[] = []
  for (const rawArtist of rawArtists) {
    const artistRec = asRecord(rawArtist)
    if (artistRec && typeof artistRec['name'] === 'string' && artistRec['name'].trim().length > 0) {
      artists.push(artistRec['name'].trim())
    }
  }

  const albumRec = asRecord(item['album'])
  const album =
    albumRec && typeof albumRec['name'] === 'string' && albumRec['name'].trim().length > 0
      ? albumRec['name'].trim()
      : null

  let artworkSourceUrl: string | null = null
  const images = albumRec && Array.isArray(albumRec['images']) ? albumRec['images'] : []
  for (const img of images) {
    const imgRec = asRecord(img)
    const candidate = imgRec && typeof imgRec['url'] === 'string' ? imgRec['url'] : null
    if (candidate && isAllowedSpotifyArtworkUrl(candidate)) {
      artworkSourceUrl = candidate
      break
    }
  }

  const durationMs =
    typeof item['duration_ms'] === 'number' && Number.isFinite(item['duration_ms']) && item['duration_ms'] > 0
      ? Math.round(item['duration_ms'])
      : 0

  const rawProgress = root['progress_ms']
  const positionMs =
    typeof rawProgress === 'number' && Number.isFinite(rawProgress) && rawProgress >= 0
      ? Math.round(Math.min(rawProgress, durationMs > 0 ? durationMs : rawProgress))
      : 0

  const isPlaying = root['is_playing'] === true
  const status: PlaybackStatus = isPlaying ? 'playing' : 'paused'

  const deviceRec = asRecord(root['device'])
  const deviceName =
    deviceRec && typeof deviceRec['name'] === 'string' && deviceRec['name'].trim().length > 0
      ? deviceRec['name'].trim()
      : null

  const volumePct = deviceRec ? deviceRec['volume_percent'] : null
  const volume =
    typeof volumePct === 'number' && Number.isFinite(volumePct)
      ? Math.max(0, Math.min(1, volumePct / 100))
      : null

  const externalUri = typeof item['uri'] === 'string' ? item['uri'] : undefined

  const track: UnifiedTrack = {
    id: `spotify:${spotifyId}`,
    source: 'spotify',
    title,
    artists,
    album,
    durationMs,
    artworkUrl: null,
    ...(externalUri ? { externalUri } : {})
  }

  return {
    track,
    status,
    positionMs,
    durationMs,
    deviceName,
    volume,
    artworkSourceUrl
  }
}
