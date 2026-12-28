import {
  parseLrcContent,
  parsePlainTextContent,
  type LyricsDocument
} from '@shared/index'
import type { LyricsLookupQuery, LyricsProviderAdapter } from './provider'

export const LRCLIB_BASE_URL = 'https://lrclib.net'
export const LRCLIB_USER_AGENT = 'MOODLY v0.1.0 (https://github.com/Sayanthp2024/MoodLy)'
export const LRCLIB_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000
const REQUEST_TIMEOUT_MS = 7000

export interface LrcLibRecord {
  readonly id?: number
  readonly trackName?: string
  readonly artistName?: string
  readonly albumName?: string
  readonly duration?: number
  readonly instrumental?: boolean
  readonly plainLyrics?: string | null
  readonly syncedLyrics?: string | null
}

/**
 * Strips common edition/version suffixes ("- Version 1", "(Remastered 2020)", "(From ...)")
 * so exact metadata variations from Spotify/SMTC still match LRCLIB cleanly.
 */
export function cleanTrackTitleForSearch(title: string): string {
  const cleaned = title
    .replace(/\s*\([^)]*(?:remaster|version|feat\.?|ft\.?|from |original|soundtrack|radio edit|edit|live|mono|stereo|deluxe|bonus|acoustic)[^)]*\)/gi, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .replace(/\s*[-–—]\s*(?:version\s*\d+|remaster(?:ed)?(?:\s*\d{4})?|radio edit|single version|album version|from\s+["'].*["']|live.*|acoustic.*|slowed.*|reverb.*)$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || title.trim()
}

function normalizeMatchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenOverlap(a: string, b: string): number {
  const tokensA = new Set(normalizeMatchText(a).split(' ').filter(Boolean))
  const tokensB = new Set(normalizeMatchText(b).split(' ').filter(Boolean))
  if (tokensA.size === 0 || tokensB.size === 0) return 0
  let hits = 0
  for (const token of tokensA) {
    if (tokensB.has(token)) hits++
  }
  return hits / Math.max(tokensA.size, tokensB.size)
}

export function selectBestLrcLibMatch(
  candidates: readonly LrcLibRecord[],
  query: {
    readonly title: string
    readonly artist: string
    readonly durationSec: number | null
    readonly requireStrictDurationOnWeakArtist: boolean
  }
): LrcLibRecord | null {
  const cleanedQueryTitle = cleanTrackTitleForSearch(query.title)
  const normQueryTitle = normalizeMatchText(cleanedQueryTitle)
  let best: LrcLibRecord | null = null
  let bestScore = -1

  for (const record of candidates) {
    if (!record || (!record.syncedLyrics && !record.plainLyrics && !record.instrumental)) {
      continue
    }

    const candTitle = cleanTrackTitleForSearch(record.trackName ?? '')
    const normCandTitle = normalizeMatchText(candTitle)
    const exactTitle = normCandTitle.length > 0 && normCandTitle === normQueryTitle
    const titleScore = exactTitle ? 1 : tokenOverlap(cleanedQueryTitle, candTitle)
    if (titleScore < 0.5) {
      continue
    }

    const artistScore =
      query.artist.trim().length > 0 && record.artistName
        ? tokenOverlap(query.artist, record.artistName)
        : 0

    const durationDiffSec =
      query.durationSec !== null &&
      typeof record.duration === 'number' &&
      Number.isFinite(record.duration)
        ? Math.abs(record.duration - query.durationSec)
        : null

    if (query.requireStrictDurationOnWeakArtist && artistScore < 0.35) {
      // Avoid matching a completely unrelated cover/song during broad title-only fallback.
      if (durationDiffSec === null || durationDiffSec > 6) {
        continue
      }
    }

    if (durationDiffSec !== null && durationDiffSec > 18) {
      continue
    }

    let score = titleScore * 50 + artistScore * 30
    if (durationDiffSec !== null) {
      score += Math.max(0, 20 - durationDiffSec * 1.5)
    }
    if (record.syncedLyrics && record.syncedLyrics.trim().length > 0) {
      score += 45
    } else if (record.plainLyrics && record.plainLyrics.trim().length > 0) {
      score += 10
    } else if (record.instrumental) {
      score -= 10
    }

    if (score > bestScore) {
      bestScore = score
      best = record
    }
  }

  return best
}

export interface LrcLibFetchOutcome {
  readonly document: LyricsDocument | null
  readonly rawContent: string | null
  readonly instrumental: boolean
}

export class LrcLibLyricsProvider implements LyricsProviderAdapter {
  readonly providerId = 'lrclib'
  readonly displayName = 'LRCLIB'
  readonly requiresAttribution = true
  readonly maxCacheTtlMs = LRCLIB_CACHE_TTL_MS

  isConfigured(): boolean {
    return true
  }

  async fetchLyrics(query: LyricsLookupQuery): Promise<LyricsDocument | null> {
    const outcome = await this.fetchWithDetails(query)
    return outcome.document
  }

  async fetchWithDetails(query: LyricsLookupQuery): Promise<LrcLibFetchOutcome> {
    const title = query.title.trim()
    const artist = query.artist.trim()
    if (!title) {
      return { document: null, rawContent: null, instrumental: false }
    }

    const durationSec =
      typeof query.durationMs === 'number' &&
      query.durationMs >= 1000 &&
      query.durationMs <= 3_600_000
        ? Math.round(query.durationMs / 1000)
        : null

    // 1. Exact signature lookup (/api/get)
    if (artist) {
      const exactParams = new URLSearchParams({
        track_name: title,
        artist_name: artist
      })
      if (query.album?.trim()) {
        exactParams.set('album_name', query.album.trim())
      }
      if (durationSec !== null) {
        exactParams.set('duration', String(durationSec))
      }
      const exact = await this.requestJson<LrcLibRecord>(`/api/get?${exactParams.toString()}`)
      if (exact) {
        const converted = this.convertRecord(exact, query.trackId)
        if (converted) return converted
      }
    }

    const cleanedTitle = cleanTrackTitleForSearch(title)

    // 2. Structured search with cleaned title + artist (/api/search)
    if (artist) {
      const structuredParams = new URLSearchParams({
        track_name: cleanedTitle,
        artist_name: artist
      })
      const list = await this.requestJson<LrcLibRecord[]>(
        `/api/search?${structuredParams.toString()}`
      )
      if (Array.isArray(list)) {
        const match = selectBestLrcLibMatch(list, {
          title: cleanedTitle,
          artist,
          durationSec,
          requireStrictDurationOnWeakArtist: false
        })
        if (match) {
          const converted = this.convertRecord(match, query.trackId)
          if (converted) return converted
        }
      }
    }

    // 3. Broad title search with strict duration verification (handles artist alias differences)
    const broadParams = new URLSearchParams({ q: cleanedTitle })
    const broadList = await this.requestJson<LrcLibRecord[]>(
      `/api/search?${broadParams.toString()}`
    )
    if (Array.isArray(broadList)) {
      const match = selectBestLrcLibMatch(broadList, {
        title: cleanedTitle,
        artist,
        durationSec,
        requireStrictDurationOnWeakArtist: true
      })
      if (match) {
        const converted = this.convertRecord(match, query.trackId)
        if (converted) return converted
      }
    }

    return { document: null, rawContent: null, instrumental: false }
  }

  private convertRecord(record: LrcLibRecord, trackId: string): LrcLibFetchOutcome | null {
    if (record.instrumental && !record.syncedLyrics && !record.plainLyrics) {
      return { document: null, rawContent: null, instrumental: true }
    }

    const cachedAtMs = Date.now()
    const expiresAtMs = cachedAtMs + this.maxCacheTtlMs
    const fallbackDurationMs =
      typeof record.duration === 'number' && Number.isFinite(record.duration) && record.duration > 0
        ? Math.round(record.duration * 1000)
        : null

    if (record.syncedLyrics && record.syncedLyrics.trim().length > 0) {
      const parsed = parseLrcContent(record.syncedLyrics, {
        trackId,
        source: 'licensed-provider',
        fallbackTitle: record.trackName ?? null,
        fallbackArtist: record.artistName ?? null,
        fallbackDurationMs,
        cachedAtMs,
        expiresAtMs
      })
      if (parsed.lines.length > 0) {
        return {
          document: { ...parsed, attribution: 'LRCLIB (lrclib.net)' },
          rawContent: record.syncedLyrics,
          instrumental: false
        }
      }
    }

    if (record.plainLyrics && record.plainLyrics.trim().length > 0) {
      const parsed = parsePlainTextContent(record.plainLyrics, {
        trackId,
        source: 'licensed-provider',
        fallbackTitle: record.trackName ?? null,
        fallbackArtist: record.artistName ?? null,
        fallbackDurationMs,
        cachedAtMs,
        expiresAtMs
      })
      if (parsed.lines.length > 0) {
        return {
          document: { ...parsed, attribution: 'LRCLIB (lrclib.net)' },
          rawContent: record.plainLyrics,
          instrumental: false
        }
      }
    }

    return null
  }

  private async requestJson<T>(pathAndQuery: string): Promise<T | null> {
    const res = await fetch(`${LRCLIB_BASE_URL}${pathAndQuery}`, {
      headers: {
        'User-Agent': LRCLIB_USER_AGENT,
        Accept: 'application/json'
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })

    if (res.status === 404) {
      return null
    }
    if (!res.ok) {
      throw new Error(`LRCLIB returned HTTP ${res.status}`)
    }
    return (await res.json()) as T
  }
}
