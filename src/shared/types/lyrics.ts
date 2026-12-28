export type LyricsFormat = 'lrc' | 'plain'

export type LyricsProviderKind = 'local-file' | 'imported' | 'licensed-provider'

export interface LyricLine {
  readonly id: string
  readonly index: number
  /** Timestamp in milliseconds from track start. Null for unsynchronized plain text lines. */
  readonly timeMs: number | null
  /** Optional end timestamp in milliseconds if known. */
  readonly endTimeMs: number | null
  readonly text: string
}

export interface LyricsDocument {
  readonly trackId: string
  readonly title: string | null
  readonly artist: string | null
  readonly album: string | null
  readonly format: LyricsFormat
  readonly source: LyricsProviderKind
  readonly language: string | null
  readonly lines: readonly LyricLine[]
  /** Timing offset in milliseconds (positive delays lyrics? Per LRC spec, positive advances lyrics earlier). */
  readonly offsetMs: number
  readonly durationMs: number | null
  readonly attribution: string | null
  readonly cachedAtMs: number | null
  readonly expiresAtMs: number | null
}

export interface CachedLyricsSummary {
  readonly trackId: string
  readonly title: string | null
  readonly artist: string | null
  readonly format: LyricsFormat
  readonly source: LyricsProviderKind
  readonly lineCount: number
  readonly offsetMs: number
  readonly durationMs: number | null
  readonly attribution: string | null
  readonly cachedAtMs: number
  readonly expiresAtMs: number | null
}

export interface ActiveLyricFrame {
  readonly activeIndex: number
  readonly previousLine: LyricLine | null
  readonly activeLine: LyricLine | null
  readonly nextLine: LyricLine | null
  /** Normalized progress [0, 1] through the active synchronized line. */
  readonly lineProgress: number
  readonly isInstrumentalBreak: boolean
  readonly isBeforeStart: boolean
  readonly isAfterEnd: boolean
}

export interface LyricsImportTextInput {
  readonly content: string
  readonly title?: string | null
  readonly artist?: string | null
  readonly source?: 'imported' | 'local-file'
}

export type LyricsImportFileResult =
  | { readonly status: 'cancelled' }
  | { readonly status: 'imported'; readonly summary: CachedLyricsSummary }

export type LyricsLookupPhase =
  | 'idle'
  | 'searching'
  | 'found'
  | 'not-found'
  | 'instrumental'
  | 'error'
  | 'disabled'

export interface LyricsLookupStatusSnapshot {
  readonly phase: LyricsLookupPhase
  readonly enabled: boolean
  readonly trackId: string | null
  readonly providerName: string | null
  readonly message: string | null
}
