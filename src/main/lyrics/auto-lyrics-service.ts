import type {
  LyricsLookupStatusSnapshot,
  SharedAppState,
  UnifiedTrack
} from '@shared/index'
import type { PersistenceContext } from '../persistence'
import type { SharedStateStore } from '../state/shared-state'
import { LrcLibLyricsProvider } from './lrclib-provider'

const PREF_AUTO_FETCH_KEY = 'lyrics.autoFetchEnabled'
const NEGATIVE_CACHE_TTL_MS = 10 * 60 * 1000

/**
 * Coordinates automatic runtime lyrics fetching on track changes across
 * Windows Media Session (Spotify Free), Spotify Web API, and Local Audio.
 * Checks SQLite cache first, obeys LRCLIB User-Agent & TTL caching terms,
 * and never scrapes Spotify's internal lyrics interface.
 */
export class AutoLyricsService {
  private readonly provider = new LrcLibLyricsProvider()
  private enabled: boolean
  private status: LyricsLookupStatusSnapshot
  private lastObservedTrackId: string | null = null
  private inFlightTrackId: string | null = null
  private readonly notFoundCache = new Map<string, number>()

  constructor(
    private readonly stateStore: SharedStateStore,
    private readonly persistence: PersistenceContext | null,
    private readonly onStatusChanged: (status: LyricsLookupStatusSnapshot) => void
  ) {
    const saved = this.persistence?.preferences.getJson<unknown>(PREF_AUTO_FETCH_KEY)
    this.enabled = typeof saved === 'boolean' ? saved : true
    this.status = {
      phase: this.enabled ? 'idle' : 'disabled',
      enabled: this.enabled,
      trackId: null,
      providerName: this.provider.displayName,
      message: null
    }
  }

  getStatus(): LyricsLookupStatusSnapshot {
    return this.status
  }

  setEnabled(enabled: boolean): LyricsLookupStatusSnapshot {
    this.enabled = enabled
    this.persistence?.preferences.setJson(PREF_AUTO_FETCH_KEY, enabled)
    this.emitStatus({
      phase: enabled ? 'idle' : 'disabled',
      enabled,
      trackId: this.stateStore.getSnapshot().playback.track?.id ?? null,
      providerName: this.provider.displayName,
      message: enabled ? null : 'Auto-fetch disabled'
    })
    if (enabled) {
      this.handleStateSnapshot(this.stateStore.getSnapshot())
    }
    return this.status
  }

  handleStateSnapshot(state: SharedAppState): void {
    const track = state.playback.track
    if (!track) {
      this.lastObservedTrackId = null
      if (this.status.phase !== 'idle' && this.status.phase !== 'disabled') {
        this.emitStatus({
          phase: this.enabled ? 'idle' : 'disabled',
          enabled: this.enabled,
          trackId: null,
          providerName: this.provider.displayName,
          message: null
        })
      }
      return
    }

    // Already have lyrics attached for this track.
    if (state.lyrics && state.lyrics.trackId === track.id) {
      this.lastObservedTrackId = track.id
      if (this.status.trackId !== track.id || this.status.phase !== 'found') {
        this.emitStatus({
          phase: 'found',
          enabled: this.enabled,
          trackId: track.id,
          providerName: state.lyrics.attribution ?? state.lyrics.source,
          message: null
        })
      }
      return
    }

    if (!this.enabled) {
      return
    }

    if (track.id === this.lastObservedTrackId && this.inFlightTrackId === track.id) {
      return
    }

    const negTimestamp = this.notFoundCache.get(track.id)
    if (negTimestamp !== undefined && Date.now() - negTimestamp < NEGATIVE_CACHE_TTL_MS) {
      return
    }

    // Wait briefly for Local Audio duration metadata only when duration is still 0? Proceed immediately if title exists.
    this.lastObservedTrackId = track.id
    void this.fetchForTrack(track, false)
  }

  async fetchForActiveTrack(): Promise<LyricsLookupStatusSnapshot> {
    const track = this.stateStore.getSnapshot().playback.track
    if (!track) {
      return this.emitStatus({
        phase: this.enabled ? 'idle' : 'disabled',
        enabled: this.enabled,
        trackId: null,
        providerName: this.provider.displayName,
        message: 'No active track to look up.'
      })
    }

    this.notFoundCache.delete(track.id)
    return this.fetchForTrack(track, true)
  }

  private async fetchForTrack(
    track: UnifiedTrack,
    forceOnline: boolean
  ): Promise<LyricsLookupStatusSnapshot> {
    // 1. SQLite cache hit (instant offline reuse)
    if (!forceOnline && this.persistence) {
      const cached = this.persistence.lyricsCache.getDocument(track.id)
      if (cached) {
        if (this.stateStore.getSnapshot().playback.track?.id === track.id) {
          this.stateStore.setActiveLyrics(cached)
        }
        return this.emitStatus({
          phase: 'found',
          enabled: this.enabled,
          trackId: track.id,
          providerName: cached.attribution ?? this.provider.displayName,
          message: 'Loaded from local cache'
        })
      }
    }

    if (this.inFlightTrackId === track.id) {
      return this.status
    }

    this.inFlightTrackId = track.id
    this.emitStatus({
      phase: 'searching',
      enabled: this.enabled,
      trackId: track.id,
      providerName: this.provider.displayName,
      message: `Searching ${this.provider.displayName}...`
    })

    try {
      const outcome = await this.provider.fetchWithDetails({
        trackId: track.id,
        title: track.title,
        artist: track.artists[0] ?? '',
        album: track.album,
        durationMs: track.durationMs > 0 ? track.durationMs : null
      })

      // Ignore stale responses if the user already skipped to a different track.
      if (this.stateStore.getSnapshot().playback.track?.id !== track.id) {
        return this.status
      }

      if (outcome.document && outcome.rawContent) {
        this.persistence?.lyricsCache.saveDocument(outcome.document, outcome.rawContent)
        this.stateStore.setActiveLyrics(outcome.document)
        return this.emitStatus({
          phase: 'found',
          enabled: this.enabled,
          trackId: track.id,
          providerName: this.provider.displayName,
          message: `${outcome.document.format.toUpperCase()} synced via ${this.provider.displayName}`
        })
      }

      if (outcome.instrumental) {
        this.notFoundCache.set(track.id, Date.now())
        return this.emitStatus({
          phase: 'instrumental',
          enabled: this.enabled,
          trackId: track.id,
          providerName: this.provider.displayName,
          message: 'Marked as instrumental on LRCLIB'
        })
      }

      this.notFoundCache.set(track.id, Date.now())
      return this.emitStatus({
        phase: 'not-found',
        enabled: this.enabled,
        trackId: track.id,
        providerName: this.provider.displayName,
        message: 'No matching lyrics found on LRCLIB'
      })
    } catch (err) {
      if (this.stateStore.getSnapshot().playback.track?.id !== track.id) {
        return this.status
      }
      return this.emitStatus({
        phase: 'error',
        enabled: this.enabled,
        trackId: track.id,
        providerName: this.provider.displayName,
        message: err instanceof Error ? err.message : 'Unable to reach LRCLIB'
      })
    } finally {
      if (this.inFlightTrackId === track.id) {
        this.inFlightTrackId = null
      }
    }
  }

  private emitStatus(next: LyricsLookupStatusSnapshot): LyricsLookupStatusSnapshot {
    this.status = next
    this.onStatusChanged(next)
    return next
  }
}
