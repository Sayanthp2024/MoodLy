import {
  DEFAULT_FLOATING_CONFIG,
  DEFAULT_MOOD_ID,
  DEFAULT_TYPOGRAPHY_OVERRIDES,
  computePlaybackPositionMs,
  type FloatingOverlayConfig,
  type LyricsDocument,
  type MoodId,
  type PlaybackControlPayload,
  type PlaybackState,
  type SharedAppState,
  type TypographyOverrides,
  type WindowStatusSnapshot
} from '@shared/index'

export type StateListener = (state: SharedAppState) => void

export interface InitialHydrationOptions {
  readonly manualMood?: MoodId | null
  readonly typography?: Partial<TypographyOverrides>
  readonly floating?: Partial<Omit<FloatingOverlayConfig, 'visible'>>
  readonly lyrics?: LyricsDocument | null
  readonly persistenceReady?: boolean
}

function buildIdlePlayback(): PlaybackState {
  return {
    status: 'idle',
    source: null,
    track: null,
    positionMs: 0,
    durationMs: 0,
    volume: 1,
    updatedAtMs: Date.now()
  }
}

function buildPreviewPlaybackForLyrics(doc: LyricsDocument): PlaybackState {
  return {
    status: 'paused',
    source: 'preview-clock',
    track: null,
    positionMs: 0,
    durationMs: doc.durationMs ?? 0,
    volume: 1,
    updatedAtMs: Date.now()
  }
}

/**
 * Authoritative main-process state mirror.
 * Every presentation window (Player, Floating, Wallpaper) reads from and subscribes to this state,
 * ensuring playback clock anchors, lyrics, mood, typography, and overlay controls remain synchronized.
 */
export class SharedStateStore {
  private state: SharedAppState
  private readonly listeners = new Set<StateListener>()

  constructor(options: InitialHydrationOptions = {}) {
    const manualMood = options.manualMood !== undefined ? options.manualMood : DEFAULT_MOOD_ID
    const effectiveMoodId = manualMood ?? DEFAULT_MOOD_ID
    const initialLyrics = options.lyrics ?? null

    this.state = {
      revision: 1,
      stage: 'stage-2-lyrics',
      mood: {
        moodId: effectiveMoodId,
        source: manualMood !== null ? 'manual' : 'default',
        manualOverride: manualMood,
        autoDetected: null,
        autoConfidence: 0
      },
      typography: {
        ...DEFAULT_TYPOGRAPHY_OVERRIDES,
        ...(options.typography ?? {})
      },
      floating: {
        ...DEFAULT_FLOATING_CONFIG,
        ...(options.floating ?? {}),
        visible: false
      },
      playback: initialLyrics ? buildPreviewPlaybackForLyrics(initialLyrics) : buildIdlePlayback(),
      lyrics: initialLyrics,
      persistenceReady: options.persistenceReady ?? false,
      windows: {
        playerOpen: false,
        playerMaximized: false,
        floatingOpen: false,
        wallpaperOpen: false
      }
    }
  }

  getSnapshot(): SharedAppState {
    return this.state
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  setManualMood(moodId: MoodId | null): SharedAppState {
    const resolvedMoodId = moodId ?? this.state.mood.autoDetected ?? DEFAULT_MOOD_ID
    const source =
      moodId !== null
        ? 'manual'
        : this.state.mood.autoDetected !== null
          ? 'auto-fused'
          : 'default'

    return this.commit({
      mood: {
        ...this.state.mood,
        moodId: resolvedMoodId,
        source,
        manualOverride: moodId
      }
    })
  }

  updateTypography(patch: Partial<TypographyOverrides>): SharedAppState {
    return this.commit({
      typography: {
        ...this.state.typography,
        ...patch
      }
    })
  }

  resetTypography(): SharedAppState {
    return this.commit({
      typography: { ...DEFAULT_TYPOGRAPHY_OVERRIDES }
    })
  }

  updateFloatingConfig(patch: Partial<FloatingOverlayConfig>): SharedAppState {
    return this.commit({
      floating: {
        ...this.state.floating,
        ...patch
      }
    })
  }

  setActiveLyrics(doc: LyricsDocument | null): SharedAppState {
    return this.commit({
      lyrics: doc,
      playback: doc ? buildPreviewPlaybackForLyrics(doc) : buildIdlePlayback()
    })
  }

  updateActiveLyricsOffset(trackId: string, offsetMs: number): SharedAppState {
    if (!this.state.lyrics || this.state.lyrics.trackId !== trackId) {
      return this.state
    }
    const clamped = Math.max(-30000, Math.min(30000, Math.round(offsetMs)))
    return this.commit({
      lyrics: {
        ...this.state.lyrics,
        offsetMs: clamped
      }
    })
  }

  controlPlayback(payload: PlaybackControlPayload, nowMs: number = Date.now()): SharedAppState {
    const doc = this.state.lyrics
    if (!doc || doc.format !== 'lrc') {
      return this.state
    }

    const durationMs = doc.durationMs ?? this.state.playback.durationMs
    const currentPos = computePlaybackPositionMs(this.state.playback, nowMs)

    switch (payload.action) {
      case 'play': {
        const startPos = durationMs > 0 && currentPos >= durationMs ? 0 : currentPos
        return this.commit({
          playback: {
            ...this.state.playback,
            status: 'playing',
            source: 'preview-clock',
            positionMs: startPos,
            durationMs,
            updatedAtMs: nowMs
          }
        })
      }

      case 'pause':
        return this.commit({
          playback: {
            ...this.state.playback,
            status: 'paused',
            source: 'preview-clock',
            positionMs: currentPos,
            durationMs,
            updatedAtMs: nowMs
          }
        })

      case 'reset':
        return this.commit({
          playback: {
            ...this.state.playback,
            status: 'paused',
            source: 'preview-clock',
            positionMs: 0,
            durationMs,
            updatedAtMs: nowMs
          }
        })

      case 'seek': {
        const clampedPos =
          durationMs > 0 ? Math.max(0, Math.min(payload.positionMs, durationMs)) : payload.positionMs
        return this.commit({
          playback: {
            ...this.state.playback,
            source: 'preview-clock',
            positionMs: clampedPos,
            durationMs,
            updatedAtMs: nowMs
          }
        })
      }
    }
  }

  updateWindowStatus(patch: Partial<WindowStatusSnapshot>): SharedAppState {
    const nextWindows: WindowStatusSnapshot = {
      ...this.state.windows,
      ...patch
    }
    const nextFloatingVisible =
      'floatingOpen' in patch ? nextWindows.floatingOpen : this.state.floating.visible

    if (
      nextWindows.playerOpen === this.state.windows.playerOpen &&
      nextWindows.playerMaximized === this.state.windows.playerMaximized &&
      nextWindows.floatingOpen === this.state.windows.floatingOpen &&
      nextWindows.wallpaperOpen === this.state.windows.wallpaperOpen &&
      nextFloatingVisible === this.state.floating.visible
    ) {
      return this.state
    }

    return this.commit({
      windows: nextWindows,
      floating: {
        ...this.state.floating,
        visible: nextFloatingVisible
      }
    })
  }

  private commit(partial: Partial<SharedAppState>): SharedAppState {
    this.state = {
      ...this.state,
      ...partial,
      revision: this.state.revision + 1
    }
    for (const listener of this.listeners) {
      listener(this.state)
    }
    return this.state
  }
}
