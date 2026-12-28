import { create } from 'zustand'
import {
  DEFAULT_FLOATING_CONFIG,
  DEFAULT_MOOD_ID,
  DEFAULT_TYPOGRAPHY_OVERRIDES,
  PRESENTATION_MODES,
  type AppRuntimeInfo,
  type AudioFeatureSnapshot,
  type CachedLyricsSummary,
  type FloatingOverlayConfig,
  type LocalPlaybackSyncPayload,
  type LocalTrackSummary,
  type LyricsImportTextInput,
  type MoodId,
  type PlaybackControlPayload,
  type PresentationMode,
  type SharedAppState,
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

function createInitialFallbackState(): SharedAppState {
  return {
    revision: 0,
    stage: 'stage-3-local-audio',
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
  readonly audioFeatures: AudioFeatureSnapshot
  readonly lastAutoLoadedLrc: boolean
  readonly hydrated: boolean
  readonly ipcError: string | null
  hydrate: () => Promise<() => void>
  setAudioFeatures: (features: AudioFeatureSnapshot) => void
  setIpcError: (message: string | null) => void
  setManualMood: (moodId: MoodId | null) => Promise<void>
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
  controlPlayback: (payload: PlaybackControlPayload) => Promise<void>
  refreshRecentTracks: () => Promise<void>
  openLocalAudioFile: () => Promise<boolean>
  loadLocalTrack: (trackId: string) => Promise<void>
  removeLocalTrack: (trackId: string) => Promise<void>
  clearLocalTrack: () => Promise<void>
  syncLocalPlayback: (payload: LocalPlaybackSyncPayload) => Promise<void>
  reportLocalDuration: (trackId: string, durationMs: number) => Promise<void>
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

      try {
        const [appInfo, shared] = await Promise.all([
          window.moodly.getAppInfo(),
          window.moodly.getState()
        ])
        let cachedLyrics: readonly CachedLyricsSummary[] = []
        let recentTracks: readonly LocalTrackSummary[] = []
        if (shared.persistenceReady) {
          ;[cachedLyrics, recentTracks] = await Promise.all([
            window.moodly.listCachedLyrics(),
            window.moodly.listRecentLocalTracks()
          ])
        }
        set({
          appInfo,
          shared,
          cachedLyrics,
          recentTracks,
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
      }
    },

    setAudioFeatures: (features) => {
      set({ audioFeatures: features })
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
    }
  }
})
