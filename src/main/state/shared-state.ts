import {
  DEFAULT_FLOATING_CONFIG,
  DEFAULT_MOOD_ID,
  DEFAULT_TYPOGRAPHY_OVERRIDES,
  computePlaybackPositionMs,
  type FloatingOverlayConfig,
  type LocalPlaybackSyncPayload,
  type LyricsDocument,
  type MoodId,
  type PlaybackControlPayload,
  type PlaybackState,
  type SharedAppState,
  type TypographyOverrides,
  type UnifiedTrack,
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

function buildIdlePlayback(volume = 1): PlaybackState {
  return {
    status: 'idle',
    source: null,
    track: null,
    positionMs: 0,
    durationMs: 0,
    volume,
    updatedAtMs: Date.now()
  }
}

function buildPreviewPlaybackForLyrics(doc: LyricsDocument, volume = 1): PlaybackState {
  return {
    status: 'paused',
    source: 'preview-clock',
    track: null,
    positionMs: 0,
    durationMs: doc.durationMs ?? 0,
    volume,
    updatedAtMs: Date.now()
  }
}

/**
 * Authoritative main-process state mirror.
 * Every presentation window (Player, Floating, Wallpaper) reads from and subscribes to this state,
 * ensuring playback clock anchors, tracks, lyrics, mood, typography, and overlay controls stay synchronized.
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
      stage: 'stage-3-local-audio',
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
    const activeLocalTrack = this.state.playback.source === 'local' && this.state.playback.track
    if (activeLocalTrack) {
      // Preserve live local audio playback when attaching or swapping lyrics.
      return this.commit({ lyrics: doc })
    }
    return this.commit({
      lyrics: doc,
      playback: doc
        ? buildPreviewPlaybackForLyrics(doc, this.state.playback.volume)
        : buildIdlePlayback(this.state.playback.volume)
    })
  }

  setActiveLocalTrack(
    track: UnifiedTrack,
    lyrics: LyricsDocument | null,
    nowMs: number = Date.now()
  ): SharedAppState {
    const durationMs = track.durationMs > 0 ? track.durationMs : lyrics?.durationMs ?? 0
    return this.commit({
      lyrics,
      playback: {
        status: 'paused',
        source: 'local',
        track,
        positionMs: 0,
        durationMs,
        volume: this.state.playback.volume,
        updatedAtMs: nowMs
      }
    })
  }

  clearLocalTrack(): SharedAppState {
    const currentTrackId = this.state.playback.track?.id ?? null
    const shouldClearLyrics =
      currentTrackId !== null && this.state.lyrics?.trackId === currentTrackId
    const nextLyrics = shouldClearLyrics ? null : this.state.lyrics

    return this.commit({
      lyrics: nextLyrics,
      playback: nextLyrics
        ? buildPreviewPlaybackForLyrics(nextLyrics, this.state.playback.volume)
        : buildIdlePlayback(this.state.playback.volume)
    })
  }

  syncLocalPlayback(payload: LocalPlaybackSyncPayload, nowMs: number = Date.now()): SharedAppState {
    const track = this.state.playback.track
    if (!track || this.state.playback.source !== 'local' || track.id !== payload.trackId) {
      return this.state
    }
    const nextDurationMs =
      payload.durationMs > 0 ? payload.durationMs : this.state.playback.durationMs
    const clampedPos =
      nextDurationMs > 0
        ? Math.max(0, Math.min(payload.positionMs, nextDurationMs))
        : Math.max(0, payload.positionMs)

    return this.commit({
      playback: {
        ...this.state.playback,
        status: payload.status,
        positionMs: clampedPos,
        durationMs: nextDurationMs,
        volume: payload.volume,
        track:
          nextDurationMs > 0 && track.durationMs !== nextDurationMs
            ? { ...track, durationMs: nextDurationMs }
            : track,
        updatedAtMs: nowMs
      }
    })
  }

  updateLocalDuration(trackId: string, durationMs: number): SharedAppState {
    const track = this.state.playback.track
    if (!track || track.id !== trackId || durationMs <= 0) {
      return this.state
    }
    if (track.durationMs === durationMs && this.state.playback.durationMs === durationMs) {
      return this.state
    }
    return this.commit({
      playback: {
        ...this.state.playback,
        durationMs,
        track: { ...track, durationMs }
      }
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
    const isLocal = this.state.playback.source === 'local' && this.state.playback.track !== null
    const doc = this.state.lyrics
    const canControlPreview = doc !== null && doc.format === 'lrc'

    if (payload.action === 'volume') {
      return this.commit({
        playback: {
          ...this.state.playback,
          volume: Math.max(0, Math.min(1, payload.volume))
        }
      })
    }

    if (!isLocal && !canControlPreview) {
      return this.state
    }

    const activeSource = isLocal ? 'local' : 'preview-clock'
    const durationMs = isLocal
      ? this.state.playback.durationMs
      : doc?.durationMs ?? this.state.playback.durationMs
    const currentPos = computePlaybackPositionMs(this.state.playback, nowMs)

    switch (payload.action) {
      case 'play': {
        const startPos = durationMs > 0 && currentPos >= durationMs ? 0 : currentPos
        return this.commit({
          playback: {
            ...this.state.playback,
            status: 'playing',
            source: activeSource,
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
            source: activeSource,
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
            source: activeSource,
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
            source: activeSource,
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
