/**
 * Canonical mood categories supported by MOODLY.
 */
export const MOOD_IDS = [
  'romantic',
  'melancholic',
  'energetic',
  'happy',
  'dreamy',
  'intense'
] as const

export type MoodId = (typeof MOOD_IDS)[number]

export type MoodResolutionSource = 'manual' | 'auto-fused' | 'default'

export interface MoodFontSpec {
  readonly family: string
  readonly cssFamily: string
  readonly license: 'SIL OFL 1.1'
  readonly packageName: string
  readonly supportsVariableWeight: boolean
  readonly weightRange: readonly [min: number, max: number]
  readonly defaultWeight: number
  readonly supportsOpticalSize: boolean
  readonly defaultOpticalSize?: number
  readonly supportsItalic: boolean
  readonly defaultItalic: boolean
  readonly defaultTrackingEm: number
  readonly defaultLineHeight: number
  readonly uppercaseByDefault: boolean
}

export interface MoodPalette {
  /** Deep canvas background color (hex). */
  readonly background: string
  /** Secondary subtle surface color for flat editorial rules/rails. */
  readonly surface: string
  /** Primary display lyric ink color. */
  readonly ink: string
  /** Secondary muted label ink color. */
  readonly mutedInk: string
  /** Emotional accent color used for single-pixel rules, active states, and atmospheric halo. */
  readonly accent: string
  /** Soft low-opacity glow hue behind kinetic typography. */
  readonly atmosphereCore: string
  /** Secondary outer horizon tone for radial depth. */
  readonly atmosphereEdge: string
}

export interface MoodMotionProfile {
  readonly name: string
  readonly tempoFeeling: 'slow' | 'measured' | 'driven' | 'buoyant' | 'suspended' | 'volatile'
  /** Suggested entry duration in milliseconds (consumed by GSAP in Stage 5). */
  readonly enterDurationMs: number
  readonly exitDurationMs: number
  /** Suggested CSS easing curve for transitions before GSAP timeline layer is added. */
  readonly easing: string
  /** Scale amplitude multiplier for emphasis peaks (0.0 – 0.15). */
  readonly emphasisScaleDelta: number
}

export interface MoodSpecimenCopy {
  readonly leadLine: string
  readonly echoLine: string
  readonly caption: string
}

export interface MoodProfile {
  readonly id: MoodId
  readonly index: string
  readonly label: string
  readonly descriptor: string
  readonly font: MoodFontSpec
  readonly palette: MoodPalette
  readonly motion: MoodMotionProfile
  /** Honest Stage 1 typographic specimen copy (NOT a fake song or fabricated lyric sync). */
  readonly specimen: MoodSpecimenCopy
}

export interface AudioFeatureSnapshot {
  /** Normalized energy [0, 1]. */
  readonly energy: number
  /** Estimated valence / brightness [0, 1]. */
  readonly valence: number
  /** Beats per minute estimate, when available. */
  readonly bpm: number | null
  /** Normalized spectral centroid brightness [0, 1]. */
  readonly brightness: number
  /** Normalized transient sharpness / punch [0, 1]. */
  readonly transientStrength: number
  readonly capturedAtMs: number
}

export interface LyricSentimentSnapshot {
  /** Normalized valence [-1, 1]. */
  readonly valence: number
  /** Emotional arousal [0, 1]. */
  readonly arousal: number
  /** Scores per canonical mood [0, 1]. */
  readonly scores: Readonly<Record<MoodId, number>>
}

export interface EffectiveMoodState {
  readonly moodId: MoodId
  readonly source: MoodResolutionSource
  /** Manual override always takes precedence over automatic classification. */
  readonly manualOverride: MoodId | null
  /** Auto-detected mood candidate populated by Stage 2+ audio/sentiment fusion. */
  readonly autoDetected: MoodId | null
  /** Confidence [0, 1] of the auto-detected classification. */
  readonly autoConfidence: number
}
