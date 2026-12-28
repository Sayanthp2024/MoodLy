import { MOOD_IDS, type LyricSentimentSnapshot, type MoodId } from '../types/mood'

/**
 * Transparent offline lexical sentiment scorer.
 * Clearly deterministic and local-only (zero external APIs or fabricated ML claims).
 */
const MOOD_LEXICON: Readonly<Record<MoodId, Readonly<Record<string, number>>>> = Object.freeze({
  romantic: {
    love: 2.0, heart: 1.6, kiss: 2.0, hold: 1.2, touch: 1.4, velvet: 1.8, warm: 1.2,
    stay: 1.1, close: 1.2, darling: 2.2, tender: 1.8, sweet: 1.3, honey: 1.4, lips: 1.8,
    arms: 1.2, forever: 1.5, breathe: 1.0, skin: 1.4, slow: 0.9, whisper: 1.2, hush: 1.3,
    midnight: 0.7, yours: 1.4, mine: 1.1, adore: 2.0, embrace: 2.0, silk: 1.5, candle: 1.5
  },
  melancholic: {
    rain: 1.6, cold: 1.5, alone: 2.0, lonely: 2.1, empty: 1.8, fade: 1.4, faded: 1.5,
    lost: 1.7, sorrow: 2.2, tears: 2.0, cry: 1.6, crying: 1.7, grey: 1.4, gray: 1.4,
    ghost: 1.6, shadow: 1.2, winter: 1.3, hollow: 1.9, miss: 1.4, gone: 1.5, silence: 1.1,
    quiet: 0.9, broken: 1.7, leave: 1.1, goodbye: 1.9, forget: 1.2, memory: 1.3, ache: 1.9,
    distant: 1.4, pale: 1.1, pane: 1.0, dusk: 1.0, fog: 1.3, grief: 2.2, regret: 1.8
  },
  energetic: {
    run: 1.5, jump: 1.8, rush: 1.9, loud: 1.8, beat: 1.6, pulse: 1.7, electric: 2.0,
    static: 1.3, speed: 1.8, fast: 1.6, drive: 1.4, lights: 1.2, floor: 1.3, dance: 1.9,
    move: 1.5, spark: 1.7, neon: 1.6, overdrive: 2.1, race: 1.7, wild: 1.5, alive: 1.6,
    energy: 1.9, thunder: 1.3, kick: 1.5, spin: 1.4, night: 0.5, chase: 1.4, turn: 0.8
  },
  happy: {
    sun: 1.7, sunlight: 2.0, sunlit: 2.0, gold: 1.6, golden: 1.8, bright: 1.5, smile: 2.1,
    laugh: 2.0, laughing: 2.0, joy: 2.2, happy: 2.3, shine: 1.7, summer: 1.6, morning: 1.3,
    bloom: 1.6, sweet: 1.0, blue: 0.5, sky: 1.0, breeze: 1.2, free: 1.5, home: 1.1,
    wonderful: 2.1, magic: 1.2, glow: 1.3, rainbow: 1.8, celebrate: 2.1, roof: 0.9, warm: 0.8,
    good: 1.2, best: 1.2, sing: 1.3, cheer: 2.0
  },
  dreamy: {
    dream: 2.2, dreaming: 2.2, cloud: 1.8, clouds: 1.8, float: 2.0, floating: 2.0, drift: 1.9,
    drifting: 1.9, mist: 1.7, moon: 1.6, moonlit: 1.9, stars: 1.6, starlight: 1.9, air: 1.1,
    soft: 1.4, soften: 1.5, haze: 1.9, hazy: 1.9, blue: 0.7, silver: 1.4, violet: 1.5,
    sleep: 1.6, tide: 1.4, ocean: 1.2, space: 1.3, cosmic: 1.7, feather: 1.6, veil: 1.5,
    halfway: 1.1, luminous: 1.8, vapor: 1.8, shimmer: 1.7, halo: 1.5, lucid: 1.9, horizon: 1.3
  },
  intense: {
    fire: 1.9, burn: 2.0, burning: 2.0, ember: 1.8, blood: 2.1, storm: 1.8, rage: 2.3,
    fury: 2.3, scream: 2.1, break: 1.6, shatter: 2.0, crash: 1.8, war: 2.0, steel: 1.5,
    dark: 1.2, obsidian: 1.7, strike: 1.9, fight: 1.8, survive: 1.6, sharp: 1.4, blade: 2.0,
    ignite: 1.9, wrath: 2.3, crimson: 1.8, choke: 1.9, collide: 1.8, thunder: 1.6, raw: 1.5,
    power: 1.5, fierce: 2.1, relentless: 2.0, flame: 1.8, ruin: 1.8, chaos: 2.0
  }
})

const MOOD_VALENCE: Readonly<Record<MoodId, number>> = Object.freeze({
  romantic: 0.45,
  melancholic: -0.7,
  energetic: 0.35,
  happy: 0.9,
  dreamy: 0.25,
  intense: -0.55
})

const MOOD_AROUSAL: Readonly<Record<MoodId, number>> = Object.freeze({
  romantic: 0.38,
  melancholic: 0.22,
  energetic: 0.9,
  happy: 0.72,
  dreamy: 0.28,
  intense: 0.96
})

function emptyScores(): Record<MoodId, number> {
  return {
    romantic: 0,
    melancholic: 0,
    energetic: 0,
    happy: 0,
    dreamy: 0,
    intense: 0
  }
}

export function analyzeLyricSentiment(text: string): LyricSentimentSnapshot | null {
  const cleaned = text.trim()
  if (!cleaned) {
    return null
  }

  const tokens = cleaned.toLowerCase().match(/[a-z']+/g) ?? []
  if (tokens.length === 0) {
    return null
  }

  const rawScores = emptyScores()
  let totalHits = 0

  for (const token of tokens) {
    for (const moodId of MOOD_IDS) {
      const weight = MOOD_LEXICON[moodId][token]
      if (weight !== undefined) {
        rawScores[moodId] += weight
        totalHits += weight
      }
    }
  }

  // Subtle punctuation cues
  const exclamationCount = (cleaned.match(/!/g) ?? []).length
  if (exclamationCount > 0) {
    const boost = Math.min(2.0, exclamationCount * 0.65)
    rawScores.energetic += boost * 0.6
    rawScores.intense += boost * 0.4
    totalHits += boost
  }

  const ellipsisCount = (cleaned.match(/\.\.\.|…/g) ?? []).length
  if (ellipsisCount > 0) {
    const boost = Math.min(1.5, ellipsisCount * 0.5)
    rawScores.melancholic += boost * 0.55
    rawScores.dreamy += boost * 0.45
    totalHits += boost
  }

  if (totalHits === 0) {
    return null
  }

  const normalized = emptyScores()
  let valence = 0
  let arousal = 0

  for (const moodId of MOOD_IDS) {
    const share = rawScores[moodId] / totalHits
    normalized[moodId] = share
    valence += share * MOOD_VALENCE[moodId]
    arousal += share * MOOD_AROUSAL[moodId]
  }

  return {
    valence: Math.max(-1, Math.min(1, valence)),
    arousal: Math.max(0, Math.min(1, arousal)),
    scores: normalized
  }
}
