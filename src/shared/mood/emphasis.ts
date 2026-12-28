import type { EmphasisLevel } from '../types/typography'

/**
 * Classifies lyrical emphasis level from line structure and live acoustic energy
 * so typography scales, tracks, and animates dynamically on emotional peaks.
 */
export function detectLyricalEmphasis(text: string, audioEnergy = 0): EmphasisLevel {
  const trimmed = text.trim()
  if (!trimmed) {
    return 'whisper'
  }

  const words = trimmed.split(/\s+/).filter(Boolean)
  const wordCount = words.length
  const hasExclamation = trimmed.includes('!')
  const hasEllipsis = trimmed.includes('...') || trimmed.includes('…')
  const upperRatio = (() => {
    const letters = trimmed.match(/[A-Za-z]/g) ?? []
    if (letters.length < 3) return 0
    const uppers = trimmed.match(/[A-Z]/g) ?? []
    return uppers.length / letters.length
  })()

  if (
    (hasExclamation && (audioEnergy >= 0.55 || upperRatio > 0.6)) ||
    (upperRatio > 0.78 && wordCount <= 5) ||
    (audioEnergy >= 0.78 && wordCount <= 4)
  ) {
    return 'climax'
  }

  if (hasExclamation || audioEnergy >= 0.6 || (wordCount <= 3 && !hasEllipsis)) {
    return 'accent'
  }

  if (hasEllipsis || (trimmed.startsWith('(') && trimmed.endsWith(')')) || (audioEnergy > 0 && audioEnergy < 0.2 && wordCount <= 5)) {
    return 'whisper'
  }

  return 'steady'
}
