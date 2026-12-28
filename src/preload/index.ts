import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC_CHANNELS } from '@shared/constants/ipc-channels'
import type { MoodlyApi, WindowAction } from '@shared/types/ipc'
import type {
  CachedLyricsSummary,
  LyricsImportFileResult,
  LyricsImportTextInput,
  LyricsLookupStatusSnapshot
} from '@shared/types/lyrics'
import type { AudioFeatureSnapshot, MoodId } from '@shared/types/mood'
import type { SpotifyConfigInput, SpotifyStatusSnapshot } from '@shared/types/spotify'
import type { SystemMediaStatusSnapshot } from '@shared/types/system-media'
import type { AppRuntimeInfo, SharedAppState } from '@shared/types/state'
import type {
  LocalOpenFileResult,
  LocalPlaybackSyncPayload,
  LocalTrackSummary,
  PlaybackControlPayload
} from '@shared/types/track'
import type { TypographyOverrides } from '@shared/types/typography'
import type { FloatingOverlayConfig, PresentationMode } from '@shared/types/window'

const moodlyApi: MoodlyApi = Object.freeze({
  getAppInfo: (): Promise<AppRuntimeInfo> => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO),

  getState: (): Promise<SharedAppState> => ipcRenderer.invoke(IPC_CHANNELS.STATE_GET),

  setManualMood: (moodId: MoodId | null): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.MOOD_SET_MANUAL, moodId),

  setAutoMoodCandidate: (moodId: MoodId | null, confidence: number): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.MOOD_SET_AUTO_CANDIDATE, { moodId, confidence }),

  updateTypography: (patch: Partial<TypographyOverrides>): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.TYPOGRAPHY_UPDATE, patch),

  resetTypography: (): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.TYPOGRAPHY_RESET),

  updateFloatingConfig: (patch: Partial<FloatingOverlayConfig>): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.FLOATING_UPDATE_CONFIG, patch),

  setPresentationModeOpen: (mode: PresentationMode, open: boolean): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_MODE_OPEN, { mode, open }),

  performWindowAction: (mode: PresentationMode, action: WindowAction): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.WINDOW_ACTION, { mode, action }),

  importLyricsFile: (): Promise<{
    readonly result: LyricsImportFileResult
    readonly state: SharedAppState
  }> => ipcRenderer.invoke(IPC_CHANNELS.LYRICS_IMPORT_FILE),

  importLyricsText: (
    input: LyricsImportTextInput
  ): Promise<{ readonly summary: CachedLyricsSummary; readonly state: SharedAppState }> =>
    ipcRenderer.invoke(IPC_CHANNELS.LYRICS_IMPORT_TEXT, input),

  listCachedLyrics: (): Promise<readonly CachedLyricsSummary[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.LYRICS_LIST_CACHED),

  loadCachedLyrics: (trackId: string): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.LYRICS_LOAD_CACHED, trackId),

  deleteCachedLyrics: (
    trackId: string
  ): Promise<{ readonly deleted: boolean; readonly state: SharedAppState }> =>
    ipcRenderer.invoke(IPC_CHANNELS.LYRICS_DELETE_CACHED, trackId),

  setLyricsOffset: (trackId: string, offsetMs: number): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.LYRICS_SET_OFFSET, { trackId, offsetMs }),

  clearActiveLyrics: (): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.LYRICS_CLEAR_ACTIVE),

  getLyricsLookupStatus: (): Promise<LyricsLookupStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.LYRICS_GET_LOOKUP_STATUS),

  setLyricsAutoFetchEnabled: (enabled: boolean): Promise<LyricsLookupStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.LYRICS_SET_AUTO_FETCH, enabled),

  fetchLyricsOnlineNow: (): Promise<{
    readonly status: LyricsLookupStatusSnapshot
    readonly state: SharedAppState
  }> => ipcRenderer.invoke(IPC_CHANNELS.LYRICS_FETCH_ONLINE),

  onLyricsLookupStatusChanged: (
    listener: (status: LyricsLookupStatusSnapshot) => void
  ): (() => void) => {
    const handler = (_event: IpcRendererEvent, status: LyricsLookupStatusSnapshot): void => {
      listener(status)
    }
    ipcRenderer.on(IPC_CHANNELS.LYRICS_LOOKUP_STATUS_CHANGED, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.LYRICS_LOOKUP_STATUS_CHANGED, handler)
    }
  },

  controlPlayback: (payload: PlaybackControlPayload): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.PLAYBACK_CONTROL, payload),

  openLocalAudioFile: (): Promise<{
    readonly result: LocalOpenFileResult
    readonly state: SharedAppState
  }> => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_OPEN_FILE),

  listRecentLocalTracks: (): Promise<readonly LocalTrackSummary[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.LOCAL_LIST_RECENT),

  loadLocalTrack: (trackId: string): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.LOCAL_LOAD_TRACK, trackId),

  removeLocalTrack: (
    trackId: string
  ): Promise<{ readonly removed: boolean; readonly state: SharedAppState }> =>
    ipcRenderer.invoke(IPC_CHANNELS.LOCAL_REMOVE_TRACK, trackId),

  clearLocalTrack: (): Promise<SharedAppState> => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_CLEAR_TRACK),

  syncLocalPlayback: (payload: LocalPlaybackSyncPayload): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.LOCAL_SYNC_PLAYBACK, payload),

  reportLocalDuration: (trackId: string, durationMs: number): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.LOCAL_REPORT_DURATION, { trackId, durationMs }),

  publishAudioFeatures: (features: AudioFeatureSnapshot): void => {
    ipcRenderer.send(IPC_CHANNELS.AUDIO_PUBLISH_FEATURES, features)
  },

  setSystemAudioBeatSync: (enabled: boolean): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_AUDIO_SET_BEAT_SYNC, enabled),

  onAudioFeaturesChanged: (listener: (features: AudioFeatureSnapshot) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, features: AudioFeatureSnapshot): void => {
      listener(features)
    }
    ipcRenderer.on(IPC_CHANNELS.AUDIO_FEATURES_CHANGED, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.AUDIO_FEATURES_CHANGED, handler)
    }
  },

  getSpotifyStatus: (): Promise<SpotifyStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.SPOTIFY_GET_STATUS),

  configureSpotify: (input: SpotifyConfigInput): Promise<SpotifyStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.SPOTIFY_CONFIGURE, input),

  connectSpotify: (): Promise<SpotifyStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.SPOTIFY_CONNECT),

  cancelSpotifyConnect: (): Promise<SpotifyStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.SPOTIFY_CANCEL_CONNECT),

  disconnectSpotify: (): Promise<{
    readonly status: SpotifyStatusSnapshot
    readonly state: SharedAppState
  }> => ipcRenderer.invoke(IPC_CHANNELS.SPOTIFY_DISCONNECT),

  pollSpotifyNow: (): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.SPOTIFY_POLL_NOW),

  onSpotifyStatusChanged: (listener: (status: SpotifyStatusSnapshot) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, status: SpotifyStatusSnapshot): void => {
      listener(status)
    }
    ipcRenderer.on(IPC_CHANNELS.SPOTIFY_STATUS_CHANGED, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.SPOTIFY_STATUS_CHANGED, handler)
    }
  },

  getSystemMediaStatus: (): Promise<SystemMediaStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.SMTC_GET_STATUS),

  setSystemMediaEnabled: (
    enabled: boolean
  ): Promise<{ readonly status: SystemMediaStatusSnapshot; readonly state: SharedAppState }> =>
    ipcRenderer.invoke(IPC_CHANNELS.SMTC_SET_ENABLED, enabled),

  pollSystemMediaNow: (): Promise<SharedAppState> =>
    ipcRenderer.invoke(IPC_CHANNELS.SMTC_POLL_NOW),

  onSystemMediaStatusChanged: (
    listener: (status: SystemMediaStatusSnapshot) => void
  ): (() => void) => {
    const handler = (_event: IpcRendererEvent, status: SystemMediaStatusSnapshot): void => {
      listener(status)
    }
    ipcRenderer.on(IPC_CHANNELS.SMTC_STATUS_CHANGED, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.SMTC_STATUS_CHANGED, handler)
    }
  },

  onStateChanged: (listener: (state: SharedAppState) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, state: SharedAppState): void => {
      listener(state)
    }
    ipcRenderer.on(IPC_CHANNELS.STATE_CHANGED, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.STATE_CHANGED, handler)
    }
  }
})

contextBridge.exposeInMainWorld('moodly', moodlyApi)
