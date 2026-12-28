import { useEffect, useRef } from 'react'
import { analyzeLyricSentiment, classifyMoodFusion, type MoodId } from '@shared/index'
import { useMoodlyStore } from '../store/useMoodlyStore'

const AUTO_UPDATE_COOLDOWN_MS = 1600

/**
 * Runs the fused audio + lyric sentiment Mood Engine inside Player Mode.
 * Always honors manual override priority in main process SharedStateStore;
 * publishes smoothed auto candidates so AUTO mode never flickers erratically.
 */
export function useAutoMoodEngine(): void {
  const lyrics = useMoodlyStore((s) => s.shared.lyrics)
  const audioFeatures = useMoodlyStore((s) => s.audioFeatures)
  const playbackSource = useMoodlyStore((s) => s.shared.playback.source)
  const setAutoMoodCandidate = useMoodlyStore((s) => s.setAutoMoodCandidate)

  const lastSentRef = useRef<{ moodId: MoodId | null; confidence: number; atMs: number }>({
    moodId: null,
    confidence: 0,
    atMs: 0
  })
  const lastTrackRef = useRef<string | null>(null)

  useEffect(() => {
    const trackKey = lyrics?.trackId ?? null
    const trackChanged = trackKey !== lastTrackRef.current
    lastTrackRef.current = trackKey

    const fullLyricsText =
      lyrics && lyrics.lines.length > 0
        ? lyrics.lines.map((line) => line.text).join(' ')
        : ''
    const sentiment = analyzeLyricSentiment(fullLyricsText)

    const hasLiveAudio = playbackSource === 'local' && audioFeatures.energy > 0.03
    const classification = classifyMoodFusion({
      audio: hasLiveAudio ? audioFeatures : null,
      sentiment
    })

    const nextMood = classification?.moodId ?? null
    const nextConfidence = classification?.confidence ?? 0
    const now = Date.now()
    const prev = lastSentRef.current

    const meaningfulChange =
      trackChanged ||
      nextMood !== prev.moodId ||
      Math.abs(nextConfidence - prev.confidence) >= 0.12

    if (!meaningfulChange) {
      return
    }
    if (!trackChanged && now - prev.atMs < AUTO_UPDATE_COOLDOWN_MS) {
      return
    }

    lastSentRef.current = { moodId: nextMood, confidence: nextConfidence, atMs: now }
    void setAutoMoodCandidate(nextMood, nextConfidence)
  }, [lyrics, audioFeatures, playbackSource, setAutoMoodCandidate])
}
