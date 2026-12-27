import type { ActiveLyricFrame, LyricLine, LyricsDocument } from '../types/lyrics'
import type { PlaybackState } from '../types/track'

const EMPTY_FRAME: ActiveLyricFrame = Object.freeze({
  activeIndex: -1,
  previousLine: null,
  activeLine: null,
  nextLine: null,
  lineProgress: 0,
  isInstrumentalBreak: false,
  isBeforeStart: true,
  isAfterEnd: false
})

/**
 * Computes live playback position from an authoritative main-process anchor
 * without flooding IPC at 60fps.
 */
export function computePlaybackPositionMs(playback: PlaybackState, nowMs: number): number {
  const maxDuration = playback.durationMs > 0 ? playback.durationMs : Number.POSITIVE_INFINITY
  if (playback.status !== 'playing') {
    return Math.max(0, Math.min(playback.positionMs, maxDuration))
  }
  const elapsed = Math.max(0, nowMs - playback.updatedAtMs)
  return Math.max(0, Math.min(playback.positionMs + elapsed, maxDuration))
}

/**
 * Binary search returning the index of the latest synchronized lyric line
 * whose timestamp is <= `effectivePositionMs`, or -1 if before the first cue.
 */
export function findActiveLyricIndex(
  lines: readonly LyricLine[],
  effectivePositionMs: number
): number {
  if (lines.length === 0) {
    return -1
  }

  let low = 0
  let high = lines.length - 1
  let result = -1

  while (low <= high) {
    const mid = (low + high) >>> 1
    const line = lines[mid]
    if (!line || line.timeMs === null) {
      high = mid - 1
      continue
    }
    if (line.timeMs <= effectivePositionMs) {
      result = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }

  return result
}

function findNeighborTextLine(
  lines: readonly LyricLine[],
  fromIndex: number,
  direction: -1 | 1
): LyricLine | null {
  let cursor = fromIndex + direction
  while (cursor >= 0 && cursor < lines.length) {
    const candidate = lines[cursor]
    if (candidate && candidate.text.trim().length > 0) {
      return candidate
    }
    cursor += direction
  }
  return null
}

/**
 * Resolves the active lyric frame for a document at `positionMs`.
 * Per the LRC specification, positive `offsetMs` shifts lyrics earlier (adds to playback time).
 */
export function resolveActiveLyricFrame(
  document: LyricsDocument | null,
  positionMs: number
): ActiveLyricFrame {
  if (!document || document.lines.length === 0) {
    return EMPTY_FRAME
  }

  if (document.format === 'plain') {
    const first = document.lines[0] ?? null
    return {
      activeIndex: 0,
      previousLine: null,
      activeLine: first,
      nextLine: findNeighborTextLine(document.lines, 0, 1),
      lineProgress: 0,
      isInstrumentalBreak: false,
      isBeforeStart: false,
      isAfterEnd: false
    }
  }

  const effectivePos = positionMs + document.offsetMs
  const activeIndex = findActiveLyricIndex(document.lines, effectivePos)

  if (activeIndex < 0) {
    return {
      activeIndex: -1,
      previousLine: null,
      activeLine: null,
      nextLine: findNeighborTextLine(document.lines, -1, 1),
      lineProgress: 0,
      isInstrumentalBreak: false,
      isBeforeStart: true,
      isAfterEnd: false
    }
  }

  const activeLine = document.lines[activeIndex] ?? null
  if (!activeLine) {
    return EMPTY_FRAME
  }

  const isInstrumentalBreak = activeLine.text.trim().length === 0
  const previousLine = findNeighborTextLine(document.lines, activeIndex, -1)
  const nextLine = findNeighborTextLine(document.lines, activeIndex, 1)

  let lineProgress = 0
  let isAfterEnd = false
  if (activeLine.timeMs !== null && activeLine.endTimeMs !== null) {
    const span = activeLine.endTimeMs - activeLine.timeMs
    if (span > 0) {
      const raw = (effectivePos - activeLine.timeMs) / span
      lineProgress = Math.max(0, Math.min(1, raw))
    }
    if (activeIndex === document.lines.length - 1 && effectivePos >= activeLine.endTimeMs) {
      isAfterEnd = true
    }
  }

  return {
    activeIndex,
    previousLine,
    activeLine: isInstrumentalBreak ? null : activeLine,
    nextLine,
    lineProgress,
    isInstrumentalBreak,
    isBeforeStart: false,
    isAfterEnd
  }
}

export function formatTimestampMs(ms: number): string {
  const safeMs = Math.max(0, Math.floor(ms))
  const totalSeconds = Math.floor(safeMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
