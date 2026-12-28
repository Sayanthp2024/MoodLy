/**
 * Unified track and playback contracts shared by Spotify and Local music adapters.
 * Stage 2 adds `preview-clock` so imported LRC files can be auditioned honestly
 * with live seek/pause/resume before Stage 3 (Local Audio) and Stage 4 (Spotify).
 */
export type MusicSourceKind = 'spotify' | 'local' | 'system-media'

export type PlaybackClockSource = MusicSourceKind | 'preview-clock'

export type LocalAudioFormat = 'mp3' | 'flac' | 'wav' | 'm4a' | 'ogg'

export interface UnifiedTrack {
  readonly id: string
  readonly source: MusicSourceKind
  readonly title: string
  readonly artists: readonly string[]
  readonly album: string | null
  readonly durationMs: number
  readonly artworkUrl: string | null
  readonly localFormat?: LocalAudioFormat
  /** Safe custom-protocol stream URL for allowlisted local audio (never a raw filesystem path). */
  readonly streamUrl?: string
  readonly externalUri?: string
}

export interface LocalTrackSummary {
  readonly id: string
  readonly title: string
  readonly artists: readonly string[]
  readonly album: string | null
  readonly durationMs: number
  readonly localFormat: LocalAudioFormat
  readonly updatedAtMs: number
  readonly hasLyrics: boolean
}

export type LocalOpenFileResult =
  | { readonly status: 'cancelled' }
  | {
      readonly status: 'opened'
      readonly track: UnifiedTrack
      readonly autoLoadedSiblingLrc: boolean
    }

export interface LocalPlaybackSyncPayload {
  readonly trackId: string
  readonly status: PlaybackStatus
  readonly positionMs: number
  readonly durationMs: number
  readonly volume: number
}

export type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'buffering'

export interface PlaybackState {
  readonly status: PlaybackStatus
  readonly source: PlaybackClockSource | null
  readonly track: UnifiedTrack | null
  /** Position anchor in milliseconds recorded at `updatedAtMs`. */
  readonly positionMs: number
  readonly durationMs: number
  readonly volume: number
  readonly updatedAtMs: number
}

export type PlaybackControlPayload =
  | { readonly action: 'play' }
  | { readonly action: 'pause' }
  | { readonly action: 'reset' }
  | { readonly action: 'seek'; readonly positionMs: number }
  | { readonly action: 'volume'; readonly volume: number }

export interface MusicSourceAdapter {
  readonly kind: MusicSourceKind
  isConnected(): boolean
  getPlaybackState(): Promise<PlaybackState>
  play(): Promise<void>
  pause(): Promise<void>
  seek(positionMs: number): Promise<void>
  dispose(): void
}
