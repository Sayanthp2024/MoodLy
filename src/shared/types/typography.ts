import type { MoodId } from './mood'

export type EmphasisLevel = 'whisper' | 'steady' | 'accent' | 'climax'

export interface TypographyOverrides {
  /** Null uses the active mood's default variable or static weight. */
  readonly weight: number | null
  /** Letter spacing offset in em, clamped by the typography engine. */
  readonly trackingOffsetEm: number
  /** Global lyric display scale factor (0.75 – 1.35). */
  readonly scale: number
  /** Enables the bundled Syne Variable experimental/electronic display face. */
  readonly useExperimentalFace: boolean
  /** Forces italic rendering when supported by the active typeface. */
  readonly italic: boolean
}

export interface ComputedTypographyStyle {
  readonly moodId: MoodId
  readonly fontFamilyName: string
  readonly cssFontFamily: string
  readonly fontWeight: number
  readonly fontStyle: 'normal' | 'italic'
  readonly fontVariationSettings: string
  readonly letterSpacingEm: number
  readonly lineHeight: number
  readonly textTransform: 'none' | 'uppercase'
  readonly scale: number
  readonly opacity: number
  readonly supportsVariableWeight: boolean
  readonly weightRange: readonly [number, number]
  readonly supportsOpticalSize: boolean
  readonly supportsItalic: boolean
  readonly isExperimentalOverride: boolean
}

export interface ExperimentalFontSpec {
  readonly family: 'Syne Variable'
  readonly cssFamily: string
  readonly license: 'SIL OFL 1.1'
  readonly packageName: '@fontsource-variable/syne'
  readonly weightRange: readonly [400, 800]
  readonly defaultWeight: number
}
