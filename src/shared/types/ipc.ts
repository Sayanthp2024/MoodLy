import type {
  CachedLyricsSummary,
  LyricsImportFileResult,
  LyricsImportTextInput
} from './lyrics'
import type { AudioFeatureSnapshot, MoodId } from './mood'
import type { AppRuntimeInfo, SharedAppState } from './state'
import type {
  LocalOpenFileResult,
  LocalPlaybackSyncPayload,
  LocalTrackSummary,
  PlaybackControlPayload
} from './track'
import type { TypographyOverrides } from './typography'
import type { FloatingOverlayConfig, PresentationMode } from './window'

export type WindowAction = 'minimize' | 'toggle-maximize' | 'close'

export interface MoodlyApi {
  readonly getAppInfo: () => Promise<AppRuntimeInfo>
  readonly getState: () => Promise<SharedAppState>
  readonly setManualMood: (moodId: MoodId | null) => Promise<SharedAppState>
  readonly updateTypography: (patch: Partial<TypographyOverrides>) => Promise<SharedAppState>
  readonly resetTypography: () => Promise<SharedAppState>
  readonly updateFloatingConfig: (patch: Partial<FloatingOverlayConfig>) => Promise<SharedAppState>
  readonly setPresentationModeOpen: (
    mode: PresentationMode,
    open: boolean
  ) => Promise<SharedAppState>
  readonly performWindowAction: (mode: PresentationMode, action: WindowAction) => Promise<void>
  readonly importLyricsFile: () => Promise<{
    readonly result: LyricsImportFileResult
    readonly state: SharedAppState
  }>
  readonly importLyricsText: (input: LyricsImportTextInput) => Promise<{
    readonly summary: CachedLyricsSummary
    readonly state: SharedAppState
  }>
  readonly listCachedLyrics: () => Promise<readonly CachedLyricsSummary[]>
  readonly loadCachedLyrics: (trackId: string) => Promise<SharedAppState>
  readonly deleteCachedLyrics: (trackId: string) => Promise<{
    readonly deleted: boolean
    readonly state: SharedAppState
  }>
  readonly setLyricsOffset: (trackId: string, offsetMs: number) => Promise<SharedAppState>
  readonly clearActiveLyrics: () => Promise<SharedAppState>
  readonly controlPlayback: (payload: PlaybackControlPayload) => Promise<SharedAppState>
  readonly openLocalAudioFile: () => Promise<{
    readonly result: LocalOpenFileResult
    readonly state: SharedAppState
  }>
  readonly listRecentLocalTracks: () => Promise<readonly LocalTrackSummary[]>
  readonly loadLocalTrack: (trackId: string) => Promise<SharedAppState>
  readonly removeLocalTrack: (trackId: string) => Promise<{
    readonly removed: boolean
    readonly state: SharedAppState
  }>
  readonly clearLocalTrack: () => Promise<SharedAppState>
  readonly syncLocalPlayback: (payload: LocalPlaybackSyncPayload) => Promise<SharedAppState>
  readonly reportLocalDuration: (trackId: string, durationMs: number) => Promise<SharedAppState>
  readonly publishAudioFeatures: (features: AudioFeatureSnapshot) => void
  readonly onAudioFeaturesChanged: (
    listener: (features: AudioFeatureSnapshot) => void
  ) => () => void
  readonly onStateChanged: (listener: (state: SharedAppState) => void) => () => void
}
