import {
  EXPERIMENTAL_FONT,
  MOOD_PROFILES,
  type ComputedTypographyStyle,
  type EmphasisLevel,
  type MoodId,
  type TypographyOverrides
} from '@shared/index'

const EMPHASIS_MULTIPLIERS: Readonly<Record<EmphasisLevel, { scale: number; opacity: number; trackingDelta: number }>> =
  Object.freeze({
    whisper: { scale: 0.92, opacity: 0.62, trackingDelta: 0.025 },
    steady: { scale: 1, opacity: 1, trackingDelta: 0 },
    accent: { scale: 1.045, opacity: 1, trackingDelta: -0.008 },
    climax: { scale: 1.09, opacity: 1, trackingDelta: -0.014 }
  })

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Computes concrete typographic styling for a mood, user overrides, and lyrical emphasis level.
 * Respects each bundled font's supported weight, optical size, and italic axes.
 */
export function computeTypographyStyle(
  moodId: MoodId,
  overrides: TypographyOverrides,
  emphasis: EmphasisLevel = 'steady'
): ComputedTypographyStyle {
  const profile = MOOD_PROFILES[moodId]
  const emphasisSpec = EMPHASIS_MULTIPLIERS[emphasis]
  const useExperimental = overrides.useExperimentalFace

  if (useExperimental) {
    const [minW, maxW] = EXPERIMENTAL_FONT.weightRange
    const targetWeight = overrides.weight ?? EXPERIMENTAL_FONT.defaultWeight
    const clampedWeight = Math.round(clamp(targetWeight, minW, maxW))
    const letterSpacingEm = clamp(
      -0.03 + overrides.trackingOffsetEm + emphasisSpec.trackingDelta,
      -0.08,
      0.24
    )

    return {
      moodId,
      fontFamilyName: EXPERIMENTAL_FONT.family,
      cssFontFamily: EXPERIMENTAL_FONT.cssFamily,
      fontWeight: clampedWeight,
      fontStyle: 'normal',
      fontVariationSettings: `'wght' ${clampedWeight}`,
      letterSpacingEm,
      lineHeight: 0.92,
      textTransform: profile.font.uppercaseByDefault ? 'uppercase' : 'none',
      scale: clamp(overrides.scale * emphasisSpec.scale, 0.7, 1.45),
      opacity: emphasisSpec.opacity,
      supportsVariableWeight: true,
      weightRange: EXPERIMENTAL_FONT.weightRange,
      supportsOpticalSize: false,
      supportsItalic: false,
      isExperimentalOverride: true
    }
  }

  const font = profile.font
  const [minW, maxW] = font.weightRange
  const targetWeight = overrides.weight ?? font.defaultWeight
  const clampedWeight = Math.round(clamp(targetWeight, minW, maxW))
  const fontStyle: 'normal' | 'italic' =
    font.supportsItalic && overrides.italic ? 'italic' : 'normal'

  const variationAxes: string[] = []
  if (font.supportsOpticalSize && font.defaultOpticalSize !== undefined) {
    variationAxes.push(`'opsz' ${font.defaultOpticalSize}`)
  }
  if (font.supportsVariableWeight) {
    variationAxes.push(`'wght' ${clampedWeight}`)
  }

  const letterSpacingEm = clamp(
    font.defaultTrackingEm + overrides.trackingOffsetEm + emphasisSpec.trackingDelta,
    -0.08,
    0.24
  )

  return {
    moodId,
    fontFamilyName: font.family,
    cssFontFamily: font.cssFamily,
    fontWeight: clampedWeight,
    fontStyle,
    fontVariationSettings: variationAxes.length > 0 ? variationAxes.join(', ') : 'normal',
    letterSpacingEm,
    lineHeight: font.defaultLineHeight,
    textTransform: font.uppercaseByDefault ? 'uppercase' : 'none',
    scale: clamp(overrides.scale * emphasisSpec.scale, 0.7, 1.45),
    opacity: emphasisSpec.opacity,
    supportsVariableWeight: font.supportsVariableWeight,
    weightRange: font.weightRange,
    supportsOpticalSize: font.supportsOpticalSize,
    supportsItalic: font.supportsItalic,
    isExperimentalOverride: false
  }
}

export function moodToCssVariables(moodId: MoodId): Record<string, string> {
  const { palette, motion } = MOOD_PROFILES[moodId]
  return {
    '--mood-bg': palette.background,
    '--mood-surface': palette.surface,
    '--mood-ink': palette.ink,
    '--mood-muted': palette.mutedInk,
    '--mood-accent': palette.accent,
    '--mood-atmo-core': palette.atmosphereCore,
    '--mood-atmo-edge': palette.atmosphereEdge,
    '--mood-ease': motion.easing,
    '--mood-duration': `${motion.enterDurationMs}ms`
  }
}
