import { MOOD_IDS, type AudioFeatureSnapshot, type LyricSentimentSnapshot, type MoodId } from '../types/mood'

export interface AutoMoodClassification {
  readonly moodId: MoodId
  readonly confidence: number
  readonly scores: Readonly<Record<MoodId, number>>
  readonly sourcesUsed: readonly ('audio' | 'lyrics')[]
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

function gaussian(value: number, target: number, spread: number): number {
  const diff = (value - target) / spread
  return Math.exp(-(diff * diff))
}

/**
 * Computes soft mood likelihoods from Web Audio features (energy, brightness, transient, BPM).
 */
export function scoreMoodsFromAudio(audio: AudioFeatureSnapshot): Record<MoodId, number> {
  const e = clamp01(audio.energy)
  const b = clamp01(audio.brightness)
  const t = clamp01(audio.transientStrength)
  const tempoNorm = audio.bpm !== null ? clamp01((audio.bpm - 60) / 110) : e * 0.7 + t * 0.3

  const raw: Record<MoodId, number> = {
    romantic: gaussian(e, 0.34, 0.28) * gaussian(b, 0.42, 0.3) * gaussian(t, 0.16, 0.24),
    melancholic: gaussian(e, 0.22, 0.26) * gaussian(b, 0.22, 0.25) * gaussian(t, 0.1, 0.22),
    energetic: gaussian(e, 0.78, 0.26) * gaussian(b, 0.62, 0.3) * (0.65 + tempoNorm * 0.35),
    happy: gaussian(e, 0.64, 0.26) * gaussian(b, 0.76, 0.26) * gaussian(tempoNorm, 0.56, 0.32),
    dreamy: gaussian(e, 0.28, 0.26) * gaussian(b, 0.6, 0.28) * gaussian(t, 0.12, 0.22),
    intense: gaussian(e, 0.88, 0.22) * gaussian(b, 0.32, 0.3) * (0.55 + t * 0.45)
  }

  let sum = 0
  for (const moodId of MOOD_IDS) {
    sum += raw[moodId]
  }
  if (sum <= 0) {
    return {
      romantic: 1 / 6,
      melancholic: 1 / 6,
      energetic: 1 / 6,
      happy: 1 / 6,
      dreamy: 1 / 6,
      intense: 1 / 6
    }
  }
  for (const moodId of MOOD_IDS) {
    raw[moodId] /= sum
  }
  return raw
}

/**
 * Fuses acoustic Web Audio features and lyrical sentiment into a single mood prediction.
 * When both signals are available, lyrics carry 0.55 weight and audio carries 0.45 weight.
 */
export function classifyMoodFusion(params: {
  readonly audio: AudioFeatureSnapshot | null
  readonly sentiment: LyricSentimentSnapshot | null
}): AutoMoodClassification | null {
  const hasAudio = params.audio !== null && (params.audio.energy > 0.03 || params.audio.capturedAtMs > 0)
  const hasLyrics = params.sentiment !== null

  if (!hasAudio && !hasLyrics) {
    return null
  }

  const audioScores = hasAudio && params.audio ? scoreMoodsFromAudio(params.audio) : null
  const lyricScores = hasLyrics && params.sentiment ? params.sentiment.scores : null

  const audioWeight = audioScores && lyricScores ? 0.45 : audioScores ? 1 : 0
  const lyricWeight = audioScores && lyricScores ? 0.55 : lyricScores ? 1 : 0

  const fused: Record<MoodId, number> = {
    romantic: 0,
    melancholic: 0,
    energetic: 0,
    happy: 0,
    dreamy: 0,
    intense: 0
  }

  let bestMood: MoodId = 'romantic'
  let bestScore = -1
  let secondScore = -1

  for (const moodId of MOOD_IDS) {
    const score = (audioScores?.[moodId] ?? 0) * audioWeight + (lyricScores?.[moodId] ?? 0) * lyricWeight
    fused[moodId] = score
    if (score > bestScore) {
      secondScore = bestScore
      bestScore = score
      bestMood = moodId
    } else if (score > secondScore) {
      secondScore = score
    }
  }

  const margin = Math.max(0, bestScore - Math.max(0, secondScore))
  // Confidence blends absolute dominance and margin over runner-up cleanly inside [0.18, 0.98].
  const confidence = Math.max(0.18, Math.min(0.98, bestScore * 0.65 + margin * 0.9 + (hasAudio && hasLyrics ? 0.14 : 0)))

  const sourcesUsed: ('audio' | 'lyrics')[] = []
  if (hasAudio) sourcesUsed.push('audio')
  if (hasLyrics) sourcesUsed.push('lyrics')

  return {
    moodId: bestMood,
    confidence: Math.round(confidence * 100) / 100,
    scores: fused,
    sourcesUsed
  }
}
