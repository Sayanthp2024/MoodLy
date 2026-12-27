import { describe, expect, it } from 'vitest'
import { DEFAULT_TYPOGRAPHY_OVERRIDES, EXPERIMENTAL_FONT, MOOD_IDS, MOOD_PROFILES } from '@shared/index'
import { resolveEffectiveMood } from '@renderer/mood'
import { computeTypographyStyle } from '@renderer/typography'

describe('Mood registry & precedence', () => {
  it('defines all six requested moods with SIL OFL 1.1 licensed bundled typefaces', () => {
    expect(MOOD_IDS).toEqual([
      'romantic',
      'melancholic',
      'energetic',
      'happy',
      'dreamy',
      'intense'
    ])

    for (const id of MOOD_IDS) {
      const profile = MOOD_PROFILES[id]
      expect(profile.font.license).toBe('SIL OFL 1.1')
      expect(profile.font.packageName.startsWith('@fontsource')).toBe(true)
      expect(profile.font.family).not.toMatch(/Inter|Poppins|Roboto/i)
    }

    expect(EXPERIMENTAL_FONT.license).toBe('SIL OFL 1.1')
    expect(EXPERIMENTAL_FONT.family).toBe('Syne Variable')
  })

  it('always gives manual override priority over auto-detected mood', () => {
    const overridden = resolveEffectiveMood({
      manualOverride: 'melancholic',
      autoDetected: 'energetic',
      autoConfidence: 0.94
    })
    expect(overridden.moodId).toBe('melancholic')
    expect(overridden.source).toBe('manual')

    const auto = resolveEffectiveMood({
      manualOverride: null,
      autoDetected: 'dreamy',
      autoConfidence: 0.81
    })
    expect(auto.moodId).toBe('dreamy')
    expect(auto.source).toBe('auto-fused')
  })
})

describe('Typography engine', () => {
  it('applies optical size and variable weight axes on Bodoni Moda', () => {
    const style = computeTypographyStyle(
      'romantic',
      { ...DEFAULT_TYPOGRAPHY_OVERRIDES, weight: 760, italic: true },
      'accent'
    )
    expect(style.fontFamilyName).toBe('Bodoni Moda Variable')
    expect(style.fontWeight).toBe(760)
    expect(style.fontStyle).toBe('italic')
    expect(style.fontVariationSettings).toContain("'opsz' 72")
    expect(style.fontVariationSettings).toContain("'wght' 760")
  })

  it('clamps non-variable font weight and disables unsupported italic on Anton', () => {
    const style = computeTypographyStyle(
      'intense',
      { ...DEFAULT_TYPOGRAPHY_OVERRIDES, weight: 900, italic: true },
      'climax'
    )
    expect(style.fontFamilyName).toBe('Anton')
    expect(style.fontWeight).toBe(400)
    expect(style.fontStyle).toBe('normal')
    expect(style.textTransform).toBe('uppercase')
  })

  it('supports Syne Variable experimental override across any mood', () => {
    const style = computeTypographyStyle(
      'happy',
      { ...DEFAULT_TYPOGRAPHY_OVERRIDES, useExperimentalFace: true, weight: 800 },
      'steady'
    )
    expect(style.isExperimentalOverride).toBe(true)
    expect(style.fontFamilyName).toBe('Syne Variable')
    expect(style.fontWeight).toBe(800)
    expect(style.fontVariationSettings).toBe("'wght' 800")
  })
})
