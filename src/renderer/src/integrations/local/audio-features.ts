import type { AudioFeatureSnapshot } from '@shared/index'

export interface BeatTrackerState {
  prevEnergy: number
  prevBassEnergy: number
  lastOnsetMs: number
  energyBaseline: number
  bassBaseline: number
  intervalsMs: number[]
}

export function createBeatTrackerState(): BeatTrackerState {
  return {
    prevEnergy: 0,
    prevBassEnergy: 0,
    lastOnsetMs: -1000,
    energyBaseline: 0.08,
    bassBaseline: 0.08,
    intervalsMs: []
  }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0
  }
  return Math.min(1, Math.max(0, value))
}

function computeMedian(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null
  }
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >>> 1
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? null
  }
  const left = sorted[mid - 1]
  const right = sorted[mid]
  return left !== undefined && right !== undefined ? (left + right) / 2 : null
}

/**
 * Extracts normalized AudioFeatureSnapshot metrics from Web Audio API time-domain
 * and frequency-domain buffers. Pure & DOM-free so DSP behavior is unit-testable.
 */
export function computeAudioFeaturesFromBuffers(
  timeDomain: Uint8Array,
  frequencyData: Uint8Array,
  sampleRate: number,
  tracker: BeatTrackerState,
  nowMs: number
): AudioFeatureSnapshot {
  let sumSquares = 0
  for (let i = 0; i < timeDomain.length; i++) {
    const sample = ((timeDomain[i] ?? 128) - 128) / 128
    sumSquares += sample * sample
  }
  const rms = timeDomain.length > 0 ? Math.sqrt(sumSquares / timeDomain.length) : 0
  // Lift quiet acoustic passages slightly for responsive visual lighting while clamping peaks.
  const energy = clamp01(rms * 2.4)

  const nyquist = Math.max(1, sampleRate / 2)
  const binHz = nyquist / Math.max(1, frequencyData.length)
  const bassEndBin = Math.max(1, Math.min(frequencyData.length, Math.ceil(260 / Math.max(1, binHz))))
  let bassSum = 0
  let weightedFreqSum = 0
  let magnitudeSum = 0
  for (let i = 0; i < frequencyData.length; i++) {
    const mag = frequencyData[i] ?? 0
    if (i < bassEndBin) {
      bassSum += mag
    }
    if (mag === 0) {
      continue
    }
    const freqHz = (i / Math.max(1, frequencyData.length)) * nyquist
    weightedFreqSum += freqHz * mag
    magnitudeSum += mag
  }
  const bassEnergy = clamp01(bassSum / Math.max(1, bassEndBin * 255))
  const centroidHz = magnitudeSum > 0 ? weightedFreqSum / magnitudeSum : 0
  // Normalize against 6 kHz where perceived tonal brightness separates warm vs airy tracks.
  const brightness = clamp01(centroidHz / 6000)

  const rmsFlux = Math.max(0, energy - tracker.prevEnergy)
  const bassFlux = Math.max(0, bassEnergy - tracker.prevBassEnergy)
  const combinedFlux = Math.max(rmsFlux, bassFlux * 1.15)
  const transientStrength = clamp01(combinedFlux * 4.5)

  // Adaptive energy + sub/bass baseline for crisp kick-drum onset and BPM estimation.
  tracker.energyBaseline = tracker.energyBaseline * 0.94 + energy * 0.06
  tracker.bassBaseline = tracker.bassBaseline * 0.92 + bassEnergy * 0.08
  const isRmsOnset =
    rmsFlux > 0.08 && energy > Math.max(0.14, tracker.energyBaseline * 1.35)
  const isBassOnset =
    bassFlux > 0.075 && bassEnergy > Math.max(0.18, tracker.bassBaseline * 1.28)
  const isOnset = (isRmsOnset || isBassOnset) && nowMs - tracker.lastOnsetMs >= 260

  if (isOnset) {
    if (tracker.lastOnsetMs > 0) {
      const interval = nowMs - tracker.lastOnsetMs
      if (interval >= 260 && interval <= 1100) {
        tracker.intervalsMs.push(interval)
        if (tracker.intervalsMs.length > 10) {
          tracker.intervalsMs.shift()
        }
      }
    }
    tracker.lastOnsetMs = nowMs
  }

  tracker.prevEnergy = energy
  tracker.prevBassEnergy = bassEnergy

  let bpm: number | null = null
  if (tracker.intervalsMs.length >= 4) {
    const medianInterval = computeMedian(tracker.intervalsMs)
    if (medianInterval !== null && medianInterval > 0) {
      const rawBpm = Math.round(60000 / medianInterval)
      if (rawBpm >= 55 && rawBpm <= 210) {
        bpm = rawBpm
      }
    }
  }

  // Acoustic brightness/energy proxy (refined with lyric sentiment in Stage 5 Mood Engine).
  const valence = clamp01(brightness * 0.58 + energy * 0.42)

  return {
    energy,
    valence,
    bpm,
    brightness,
    transientStrength,
    capturedAtMs: Math.round(nowMs)
  }
}
