import { describe, expect, it } from 'vitest'
import {
  analyzeLyricSentiment,
  classifyMoodFusion,
  detectLyricalEmphasis
} from '@shared/index'
import { SharedStateStore } from '../src/main/state/shared-state'

describe('Automatic Mood Engine (sentiment + audio fusion)', () => {
  it('classifies distinct emotional moods accurately from lyric text', () => {
    const romantic = analyzeLyricSentiment('Hold me close in velvet silence, kiss me slow forever')
    expect(romantic).not.toBeNull()
    expect(romantic?.scores.romantic).toBeGreaterThan(romantic?.scores.intense ?? 0)

    const melancholic = analyzeLyricSentiment('Rain and tears alone in this empty cold winter room...')
    expect(melancholic?.scores.melancholic).toBeGreaterThan(0.5)

    const intense = analyzeLyricSentiment('Burning embers scream through the storm, shatter and fight!')
    expect(intense?.scores.intense).toBeGreaterThan(intense?.scores.happy ?? 0)

    const dreamy = analyzeLyricSentiment('Floating through silver clouds and moonlit vapor in soft haze')
    expect(dreamy?.scores.dreamy).toBeGreaterThan(0.5)
  })

  it('fuses acoustic Web Audio features with lyric sentiment and returns bounded confidence', () => {
    const sentiment = analyzeLyricSentiment('Golden sunlight, smile and laugh under the bright morning sky')
    const result = classifyMoodFusion({
      audio: {
        energy: 0.65,
        valence: 0.72,
        bpm: 122,
        brightness: 0.78,
        transientStrength: 0.35,
        capturedAtMs: 1000
      },
      sentiment
    })

    expect(result).not.toBeNull()
    expect(result?.moodId).toBe('happy')
    expect(result?.sourcesUsed).toEqual(['audio', 'lyrics'])
    expect(result?.confidence).toBeGreaterThan(0.4)
    expect(result?.confidence).toBeLessThanOrEqual(0.98)
  })

  it('detects lyrical emphasis dynamically from punctuation, casing, and acoustic energy', () => {
    expect(detectLyricalEmphasis('HOLD THE FIRE!', 0.8)).toBe('climax')
    expect(detectLyricalEmphasis('Run fast!', 0.4)).toBe('accent')
    expect(detectLyricalEmphasis('(fade away...)', 0.12)).toBe('whisper')
    expect(detectLyricalEmphasis('walking slowly down the avenue tonight', 0.3)).toBe('steady')
  })

  it('enforces manual override precedence over auto-detected candidates in SharedStateStore', () => {
    const store = new SharedStateStore({ manualMood: 'romantic' })

    // Auto classification updates candidate without overriding manual choice
    store.setAutoMoodCandidate('intense', 0.91)
    expect(store.getSnapshot().mood.moodId).toBe('romantic')
    expect(store.getSnapshot().mood.source).toBe('manual')
    expect(store.getSnapshot().mood.autoDetected).toBe('intense')

    // Clearing manual override (AUTO mode) immediately activates the fused candidate
    store.setManualMood(null)
    expect(store.getSnapshot().mood.moodId).toBe('intense')
    expect(store.getSnapshot().mood.source).toBe('auto-fused')

    // Selecting a manual mood overrides AUTO again immediately
    store.setManualMood('dreamy')
    expect(store.getSnapshot().mood.moodId).toBe('dreamy')
    expect(store.getSnapshot().mood.source).toBe('manual')
  })
})
