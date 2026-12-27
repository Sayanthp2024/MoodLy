import { create } from 'zustand'
import {
  DEFAULT_FLOATING_CONFIG,
  DEFAULT_MOOD_ID,
  DEFAULT_TYPOGRAPHY_OVERRIDES,
  PRESENTATION_MODES,
  type AppRuntimeInfo,
  type CachedLyricsSummary,
  type FloatingOverlayConfig,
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

function createInitialFallbackState(): SharedAppState {
  return {
    revision: 0,
    stage: 'stage-2-lyrics',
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
  readonly hydrated: boolean
  readonly ipcError: string | null
  hydrate: () => Promise<() => void>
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
    hydrated: false,
    ipcError: null,

    hydrate: async () => {
      const unsubscribe = window.moodly.onStateChanged((next) => {
        applyShared(next)
      })

      try {
        const [appInfo, shared] = await Promise.all([
          window.moodly.getAppInfo(),
          window.moodly.getState()
        ])
        let cachedLyrics: readonly CachedLyricsSummary[] = []
        if (shared.persistenceReady) {
          cachedLyrics = await window.moodly.listCachedLyrics()
        }
        set({
          appInfo,
          shared,
          cachedLyrics,
          hydrated: true,
          ipcError: null
        })
      } catch (err) {
        set({
          hydrated: true,
          ipcError: err instanceof Error ? err.message : 'Failed to connect to MOODLY main process.'
        })
      }

      return unsubscribe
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
    }
  }
})
