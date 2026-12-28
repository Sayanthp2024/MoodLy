import { create } from 'zustand'
import {
  DEFAULT_FLOATING_CONFIG,
  DEFAULT_MOOD_ID,
  DEFAULT_SPOTIFY_REDIRECT_PORT,
  DEFAULT_TYPOGRAPHY_OVERRIDES,
  PRESENTATION_MODES,
  SPOTIFY_REDIRECT_PATH,
  type AppRuntimeInfo,
  type AudioFeatureSnapshot,
  type CachedLyricsSummary,
  type FloatingOverlayConfig,
  type LocalPlaybackSyncPayload,
  type LocalTrackSummary,
  type LyricsImportTextInput,
  type LyricsLookupStatusSnapshot,
  type MoodId,
  type PlaybackControlPayload,
  type PresentationMode,
  type SharedAppState,
  type SpotifyConfigInput,
  type SpotifyStatusSnapshot,
  type SystemMediaStatusSnapshot,
  type TypographyOverrides,
  type WindowAction
} from '@shared/index'

export function resolvePresentationModeFromHash(hash: string): PresentationMode {
  const cleaned = hash.replace(/^#\/?/, '').trim().toLowerCase()
  if ((PRESENTATION_MODES as readonly string[]).includes(cleaned)) {
    return cleaned as PresentationMode
  }
  return 'player'
}

const IDLE_AUDIO_FEATURES: AudioFeatureSnapshot = Object.freeze({
  energy: 0,
  valence: 0.5,
  bpm: null,
  brightness: 0,
  transientStrength: 0,
  capturedAtMs: 0
})

const INITIAL_SPOTIFY_STATUS: SpotifyStatusSnapshot = Object.freeze({
  phase: 'disconnected',
  configured: false,
  clientId: '',
  redirectUri: `http://127.0.0.1:${DEFAULT_SPOTIFY_REDIRECT_PORT}${SPOTIFY_REDIRECT_PATH}`,
  redirectPort: DEFAULT_SPOTIFY_REDIRECT_PORT,
  encryptionAvailable: false,
  accountName: null,
  deviceName: null,
  isPolling: false,
  lastSyncedAtMs: null,
  lastError: null
})

const INITIAL_SMTC_STATUS: SystemMediaStatusSnapshot = Object.freeze({
  supported: false,
  enabled: false,
  active: false,
  sourceApp: null,
  sourceLabel: null,
  lastSyncedAtMs: null,
  lastError: null
})

const INITIAL_LOOKUP_STATUS: LyricsLookupStatusSnapshot = Object.freeze({
  phase: 'idle',
  enabled: true,
  trackId: null,
  providerName: 'LRCLIB',
  message: null
})

function createInitialFallbackState(): SharedAppState {
  return {
    revision: 0,
    stage: 'stage-5-motion',
    mood: {
      moodId: DEFAULT_MOOD_ID,
      source: 'default',
      manualOverride: DEFAULT_MOOD_ID,
      autoDetected: null,
      autoConfidence: 0
    },
    typography: { ...DEFAULT_TYPOGRAPHY_OVERRIDES },
    floating: { ...DEFAULT_FLOATING_CONFIG },
    playback: {
      status: 'idle',
      source: null,
      track: null,
      positionMs: 0,
      durationMs: 0,
      volume: 1,
      updatedAtMs: 0
    },
    lyrics: null,
    persistenceReady: false,
    systemAudioBeatSync: false,
    windows: {
      playerOpen: true,
      playerMaximized: false,
      floatingOpen: false,
      wallpaperOpen: false
    }
  }
}

interface MoodlyStoreState {
  readonly appInfo: AppRuntimeInfo | null
  readonly shared: SharedAppState
  readonly cachedLyrics: readonly CachedLyricsSummary[]
  readonly recentTracks: readonly LocalTrackSummary[]
  readonly spotifyStatus: SpotifyStatusSnapshot
  readonly systemMediaStatus: SystemMediaStatusSnapshot
  readonly lyricsLookupStatus: LyricsLookupStatusSnapshot
  readonly audioFeatures: AudioFeatureSnapshot
  readonly lastAutoLoadedLrc: boolean
  readonly hydrated: boolean
  readonly ipcError: string | null
  hydrate: () => Promise<() => void>
  setAudioFeatures: (features: AudioFeatureSnapshot) => void
  setSystemAudioBeatSync: (enabled: boolean) => Promise<void>
  setIpcError: (message: string | null) => void
  setManualMood: (moodId: MoodId | null) => Promise<void>
  setAutoMoodCandidate: (moodId: MoodId | null, confidence: number) => Promise<void>
  updateTypography: (patch: Partial<TypographyOverrides>) => Promise<void>
  resetTypography: () => Promise<void>
  updateFloatingConfig: (patch: Partial<FloatingOverlayConfig>) => Promise<void>
  setPresentationModeOpen: (mode: PresentationMode, open: boolean) => Promise<void>
  performWindowAction: (mode: PresentationMode, action: WindowAction) => Promise<void>
  refreshCachedLyrics: () => Promise<void>
  importLyricsFile: () => Promise<boolean>
  importLyricsText: (input: LyricsImportTextInput) => Promise<boolean>
  loadCachedLyrics: (trackId: string) => Promise<void>
  deleteCachedLyrics: (trackId: string) => Promise<void>
  setLyricsOffset: (trackId: string, offsetMs: number) => Promise<void>
  clearActiveLyrics: () => Promise<void>
  setLyricsAutoFetchEnabled: (enabled: boolean) => Promise<void>
  fetchLyricsOnlineNow: () => Promise<void>
  controlPlayback: (payload: PlaybackControlPayload) => Promise<void>
  refreshRecentTracks: () => Promise<void>
  openLocalAudioFile: () => Promise<boolean>
  loadLocalTrack: (trackId: string) => Promise<void>
  removeLocalTrack: (trackId: string) => Promise<void>
  clearLocalTrack: () => Promise<void>
  syncLocalPlayback: (payload: LocalPlaybackSyncPayload) => Promise<void>
  reportLocalDuration: (trackId: string, durationMs: number) => Promise<void>
  refreshSpotifyStatus: () => Promise<void>
  configureSpotify: (input: SpotifyConfigInput) => Promise<boolean>
  connectSpotify: () => Promise<void>
  cancelSpotifyConnect: () => Promise<void>
  disconnectSpotify: () => Promise<void>
  pollSpotifyNow: () => Promise<void>
  refreshSystemMediaStatus: () => Promise<void>
  setSystemMediaEnabled: (enabled: boolean) => Promise<void>
  pollSystemMediaNow: () => Promise<void>
}

export const useMoodlyStore = create<MoodlyStoreState>((set, get) => {
  const applyShared = (next: SharedAppState): void => {
    if (next.revision >= get().shared.revision) {
      set({ shared: next, ipcError: null })
    }
  }

  return {
    appInfo: null,
    shared: createInitialFallbackState(),
    cachedLyrics: [],
    recentTracks: [],
    spotifyStatus: INITIAL_SPOTIFY_STATUS,
    systemMediaStatus: INITIAL_SMTC_STATUS,
    lyricsLookupStatus: INITIAL_LOOKUP_STATUS,
    audioFeatures: IDLE_AUDIO_FEATURES,
    lastAutoLoadedLrc: false,
    hydrated: false,
    ipcError: null,

    hydrate: async () => {
      const unsubscribeState = window.moodly.onStateChanged((next) => {
        applyShared(next)
      })
      const unsubscribeFeatures = window.moodly.onAudioFeaturesChanged((features) => {
        set({ audioFeatures: features })
      })
      const unsubscribeSpotify = window.moodly.onSpotifyStatusChanged((spotifyStatus) => {
        set({ spotifyStatus })
      })
      const unsubscribeSmtc = window.moodly.onSystemMediaStatusChanged((systemMediaStatus) => {
        set({ systemMediaStatus })
      })
      const unsubscribeLookup = window.moodly.onLyricsLookupStatusChanged((lyricsLookupStatus) => {
        set({ lyricsLookupStatus })
        if (lyricsLookupStatus.phase === 'found') {
          void get().refreshCachedLyrics()
        }
      })

      try {
        const [appInfo, shared, systemMediaStatus, lyricsLookupStatus] = await Promise.all([
          window.moodly.getAppInfo(),
          window.moodly.getState(),
          window.moodly.getSystemMediaStatus(),
          window.moodly.getLyricsLookupStatus()
        ])
        let cachedLyrics: readonly CachedLyricsSummary[] = []
        let recentTracks: readonly LocalTrackSummary[] = []
        let spotifyStatus = INITIAL_SPOTIFY_STATUS
        if (shared.persistenceReady) {
          ;[cachedLyrics, recentTracks, spotifyStatus] = await Promise.all([
            window.moodly.listCachedLyrics(),
            window.moodly.listRecentLocalTracks(),
            window.moodly.getSpotifyStatus()
          ])
        }
        set({
          appInfo,
          shared,
          cachedLyrics,
          recentTracks,
          spotifyStatus,
          systemMediaStatus,
          lyricsLookupStatus,
          hydrated: true,
          ipcError: null
        })
      } catch (err) {
        set({
          hydrated: true,
          ipcError: err instanceof Error ? err.message : 'Failed to connect to MOODLY main process.'
        })
      }

      return () => {
        unsubscribeState()
        unsubscribeFeatures()
        unsubscribeSpotify()
        unsubscribeSmtc()
        unsubscribeLookup()
      }
    },

    setAudioFeatures: (features) => {
      set({ audioFeatures: features })
    },

    setSystemAudioBeatSync: async (enabled) => {
      try {
        const next = await window.moodly.setSystemAudioBeatSync(enabled)
        applyShared(next)
      } catch (err) {
        set({
          ipcError:
            err instanceof Error ? err.message : 'Unable to toggle system audio beat sync.'
        })
      }
    },

    setIpcError: (message) => {
      set({ ipcError: message })
    },

    setManualMood: async (moodId) => {
      try {
        const next = await window.moodly.setManualMood(moodId)
        applyShared(next)
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to update mood.' })
      }
    },

    setAutoMoodCandidate: async (moodId, confidence) => {
      try {
        const next = await window.moodly.setAutoMoodCandidate(moodId, confidence)
        applyShared(next)
      } catch {
        // Non-fatal background classification update.
      }
    },

    updateTypography: async (patch) => {
      try {
        const next = await window.moodly.updateTypography(patch)
        applyShared(next)
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to update typography.' })
      }
    },

    resetTypography: async () => {
      try {
        const next = await window.moodly.resetTypography()
        applyShared(next)
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to reset typography.' })
      }
    },

    updateFloatingConfig: async (patch) => {
      try {
        const next = await window.moodly.updateFloatingConfig(patch)
        applyShared(next)
      } catch (err) {
        set({
          ipcError: err instanceof Error ? err.message : 'Failed to update floating overlay.'
        })
      }
    },

    setPresentationModeOpen: async (mode, open) => {
      try {
        const next = await window.moodly.setPresentationModeOpen(mode, open)
        applyShared(next)
      } catch (err) {
        set({
          ipcError: err instanceof Error ? err.message : 'Failed to switch presentation mode.'
        })
      }
    },

    performWindowAction: async (mode, action) => {
      try {
        await window.moodly.performWindowAction(mode, action)
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Window action failed.' })
      }
    },

    refreshCachedLyrics: async () => {
      try {
        const cachedLyrics = await window.moodly.listCachedLyrics()
        set({ cachedLyrics, ipcError: null })
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to read lyrics cache.' })
      }
    },

    importLyricsFile: async () => {
      try {
        const { result, state } = await window.moodly.importLyricsFile()
        applyShared(state)
        if (result.status === 'imported') {
          await get().refreshCachedLyrics()
          return true
        }
        return false
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to import lyrics file.' })
        return false
      }
    },

    importLyricsText: async (input) => {
      try {
        const { state } = await window.moodly.importLyricsText(input)
        applyShared(state)
        await get().refreshCachedLyrics()
        return true
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to import lyrics text.' })
        return false
      }
    },

    loadCachedLyrics: async (trackId) => {
      try {
        const next = await window.moodly.loadCachedLyrics(trackId)
        applyShared(next)
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to load cached lyrics.' })
      }
    },

    deleteCachedLyrics: async (trackId) => {
      try {
        const { state } = await window.moodly.deleteCachedLyrics(trackId)
        applyShared(state)
        await get().refreshCachedLyrics()
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to delete cached lyrics.' })
      }
    },

    setLyricsOffset: async (trackId, offsetMs) => {
      try {
        const next = await window.moodly.setLyricsOffset(trackId, offsetMs)
        applyShared(next)
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to adjust lyrics offset.' })
      }
    },

    clearActiveLyrics: async () => {
      try {
        const next = await window.moodly.clearActiveLyrics()
        applyShared(next)
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to clear lyrics.' })
      }
    },

    setLyricsAutoFetchEnabled: async (enabled) => {
      try {
        const lyricsLookupStatus = await window.moodly.setLyricsAutoFetchEnabled(enabled)
        set({ lyricsLookupStatus })
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to toggle auto-lyrics.' })
      }
    },

    fetchLyricsOnlineNow: async () => {
      try {
        const { status, state } = await window.moodly.fetchLyricsOnlineNow()
        applyShared(state)
        set({ lyricsLookupStatus: status })
        if (status.phase === 'found') {
          await get().refreshCachedLyrics()
        }
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Online lyrics lookup failed.' })
      }
    },

    controlPlayback: async (payload) => {
      try {
        const next = await window.moodly.controlPlayback(payload)
        applyShared(next)
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Playback control failed.' })
      }
    },

    refreshRecentTracks: async () => {
      try {
        const recentTracks = await window.moodly.listRecentLocalTracks()
        set({ recentTracks, ipcError: null })
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to read recent tracks.' })
      }
    },

    openLocalAudioFile: async () => {
      try {
        const { result, state } = await window.moodly.openLocalAudioFile()
        applyShared(state)
        if (result.status === 'opened') {
          set({ lastAutoLoadedLrc: result.autoLoadedSiblingLrc })
          await Promise.all([get().refreshRecentTracks(), get().refreshCachedLyrics()])
          return true
        }
        return false
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to open local audio file.' })
        return false
      }
    },

    loadLocalTrack: async (trackId) => {
      try {
        const next = await window.moodly.loadLocalTrack(trackId)
        applyShared(next)
        set({ lastAutoLoadedLrc: false })
        await Promise.all([get().refreshRecentTracks(), get().refreshCachedLyrics()])
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to load local track.' })
      }
    },

    removeLocalTrack: async (trackId) => {
      try {
        const { state } = await window.moodly.removeLocalTrack(trackId)
        applyShared(state)
        await get().refreshRecentTracks()
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to remove local track.' })
      }
    },

    clearLocalTrack: async () => {
      try {
        const next = await window.moodly.clearLocalTrack()
        applyShared(next)
        set({ audioFeatures: IDLE_AUDIO_FEATURES, lastAutoLoadedLrc: false })
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to clear local track.' })
      }
    },

    syncLocalPlayback: async (payload) => {
      try {
        const next = await window.moodly.syncLocalPlayback(payload)
        applyShared(next)
      } catch {
        // Ignore transient sync mismatch after track unload.
      }
    },

    reportLocalDuration: async (trackId, durationMs) => {
      try {
        const next = await window.moodly.reportLocalDuration(trackId, durationMs)
        applyShared(next)
        await get().refreshRecentTracks()
      } catch {
        // Non-fatal metadata update.
      }
    },

    refreshSpotifyStatus: async () => {
      try {
        const spotifyStatus = await window.moodly.getSpotifyStatus()
        set({ spotifyStatus })
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to read Spotify status.' })
      }
    },

    configureSpotify: async (input) => {
      try {
        const spotifyStatus = await window.moodly.configureSpotify(input)
        set({ spotifyStatus, ipcError: null })
        return true
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Invalid Spotify configuration.' })
        return false
      }
    },

    connectSpotify: async () => {
      try {
        const spotifyStatus = await window.moodly.connectSpotify()
        set({ spotifyStatus, ipcError: null })
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to start Spotify sign-in.' })
      }
    },

    cancelSpotifyConnect: async () => {
      try {
        const spotifyStatus = await window.moodly.cancelSpotifyConnect()
        set({ spotifyStatus })
      } catch {
        // Ignore cancel failures.
      }
    },

    disconnectSpotify: async () => {
      try {
        const { status, state } = await window.moodly.disconnectSpotify()
        applyShared(state)
        set({ spotifyStatus: status })
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Failed to disconnect Spotify.' })
      }
    },

    pollSpotifyNow: async () => {
      try {
        const next = await window.moodly.pollSpotifyNow()
        applyShared(next)
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Spotify sync failed.' })
      }
    },

    refreshSystemMediaStatus: async () => {
      try {
        const systemMediaStatus = await window.moodly.getSystemMediaStatus()
        set({ systemMediaStatus })
      } catch {
        // Non-fatal status check.
      }
    },

    setSystemMediaEnabled: async (enabled) => {
      try {
        const { status, state } = await window.moodly.setSystemMediaEnabled(enabled)
        applyShared(state)
        set({ systemMediaStatus: status, ipcError: null })
      } catch (err) {
        set({
          ipcError: err instanceof Error ? err.message : 'Failed to toggle Windows Media Session.'
        })
      }
    },

    pollSystemMediaNow: async () => {
      try {
        const next = await window.moodly.pollSystemMediaNow()
        applyShared(next)
      } catch (err) {
        set({ ipcError: err instanceof Error ? err.message : 'Windows Media Session sync failed.' })
      }
    }
  }
})
