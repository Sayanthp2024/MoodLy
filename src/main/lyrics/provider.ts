import type { LyricsDocument } from '@shared/index'

export interface LyricsLookupQuery {
  readonly trackId: string
  readonly title: string
  readonly artist: string
  readonly album?: string | null
  readonly durationMs?: number | null
}

/**
 * Contract for licensed external lyrics providers.
 *
 * Policy:
 * - MOODLY NEVER scrapes Spotify's internal lyrics interface or unauthorized endpoints.
 * - Any remote provider plugged into this interface must explicitly declare
 *   attribution display requirements and maximum cache retention TTL.
 */
export interface LyricsProviderAdapter {
  readonly providerId: string
  readonly displayName: string
  readonly requiresAttribution: boolean
  /** Maximum caching duration in milliseconds permitted by provider terms (0 = do not cache). */
  readonly maxCacheTtlMs: number
  isConfigured(): boolean
  fetchLyrics(query: LyricsLookupQuery): Promise<LyricsDocument | null>
}
