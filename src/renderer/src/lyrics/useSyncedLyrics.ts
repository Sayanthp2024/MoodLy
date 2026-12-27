import { useEffect, useState } from 'react'
import {
  computePlaybackPositionMs,
  resolveActiveLyricFrame,
  type ActiveLyricFrame,
  type LyricsDocument
} from '@shared/index'
import { useMoodlyStore } from '../store/useMoodlyStore'

export interface SyncedLyricsState {
  readonly document: LyricsDocument | null
  readonly positionMs: number
  readonly frame: ActiveLyricFrame
  readonly isPlaying: boolean
}

/**
 * Derives smooth 60fps lyric synchronization from the main-process playback anchor
 * without flooding IPC. Pauses rAF immediately when playback is idle or paused.
 */
export function useSyncedLyrics(): SyncedLyricsState {
  const playback = useMoodlyStore((s) => s.shared.playback)
  const lyrics = useMoodlyStore((s) => s.shared.lyrics)
  const [positionMs, setPositionMs] = useState<number>(() =>
    computePlaybackPositionMs(playback, Date.now())
  )

  useEffect(() => {
    setPositionMs(computePlaybackPositionMs(playback, Date.now()))

    if (playback.status !== 'playing') {
      return
    }

    let rafId = 0
    const tick = (): void => {
      const nextPos = computePlaybackPositionMs(playback, Date.now())
      setPositionMs(nextPos)
      if (playback.durationMs > 0 && nextPos >= playback.durationMs) {
        return
      }
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [playback])

  const frame = resolveActiveLyricFrame(lyrics, positionMs)

  return {
    document: lyrics,
    positionMs,
    frame,
    isPlaying: playback.status === 'playing'
  }
}
