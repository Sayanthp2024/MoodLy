import {
  DEFAULT_MOOD_ID,
  MOOD_PROFILES,
  type AudioFeatureSnapshot,
  type EffectiveMoodState,
  type LyricSentimentSnapshot,
  type MoodId,
  type MoodProfile
} from '@shared/index'

export interface MoodResolutionInput {
  readonly manualOverride: MoodId | null
  readonly autoDetected: MoodId | null
  readonly autoConfidence: number
  readonly audio?: AudioFeatureSnapshot | null
  readonly sentiment?: LyricSentimentSnapshot | null
}

/**
 * Resolves the effective mood, enforcing the core invariant:
 * manual user mood overrides ALWAYS take priority over automatic classification.
 *
 * Audio feature + lyric sentiment fusion is scheduled for Stage 2+;
 * in Stage 1 this module resolves manual/default/auto-candidate inputs deterministically.
 */
export function resolveEffectiveMood(input: MoodResolutionInput): EffectiveMoodState {
  if (input.manualOverride !== null) {
    return {
      moodId: input.manualOverride,
      source: 'manual',
      manualOverride: input.manualOverride,
      autoDetected: input.autoDetected,
      autoConfidence: input.autoConfidence
    }
  }

  if (input.autoDetected !== null) {
    return {
      moodId: input.autoDetected,
      source: 'auto-fused',
      manualOverride: null,
      autoDetected: input.autoDetected,
      autoConfidence: input.autoConfidence
    }
  }

  return {
    moodId: DEFAULT_MOOD_ID,
    source: 'default',
    manualOverride: null,
    autoDetected: null,
    autoConfidence: 0
  }
}

export function getMoodProfile(moodId: MoodId): MoodProfile {
  return MOOD_PROFILES[moodId]
}
