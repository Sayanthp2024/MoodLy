import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  detectLyricalEmphasis,
  MOOD_LIST,
  MOOD_PROFILES,
  VISUAL_EFFECT_MODES,
  type MoodId
} from '@shared/index'
import { animateLyricEntrance } from '../../animation'
import { MoodAmbienceCanvas } from '../../components/MoodAmbienceCanvas'
import { useSyncedLyrics } from '../../lyrics'
import { useMoodlyStore } from '../../store/useMoodlyStore'
import { computeTypographyStyle, moodToCssVariables } from '../../typography'

const MOOD_BREATHE_SCALE: Readonly<Record<MoodId, number>> = {
  romantic: 0.012,
  melancholic: 0.01,
  energetic: 0.022,
  happy: 0.018,
  dreamy: 0.014,
  intense: 0.022
}

const SHORT_MOOD_LABELS: Readonly<Record<MoodId, string>> = {
  romantic: 'ROM',
  melancholic: 'MEL',
  energetic: 'ENE',
  happy: 'HAP',
  dreamy: 'DRM',
  intense: 'INT'
}

const HARMONIC_BAR_COUNT = 9
const HARMONIC_BAR_WEIGHTS = [0.42, 0.62, 0.82, 0.96, 1.0, 0.96, 0.82, 0.62, 0.42] as const

/**
 * Floating Mode: transparent, frameless, always-on-top lyric overlay.
 * Keeps typography calm, steady, and effortlessly readable while a critically smoothed
 * musical envelope (sustained energy, tonal brightness, gentle rhythmic crests) drives
 * subtle floating drift and a symmetrical 9-bar harmonic ribbon underneath the line.
 */
export function FloatingMode() {
  const [hovered, setHovered] = useState(false)
  const leadRef = useRef<HTMLParagraphElement | null>(null)
  const echoRef = useRef<HTMLParagraphElement | null>(null)
  const floatWrapRef = useRef<HTMLDivElement | null>(null)
  const eqRibbonRef = useRef<HTMLDivElement | null>(null)
  const eqBarRefs = useRef<(HTMLSpanElement | null)[]>([])

  const shared = useMoodlyStore((s) => s.shared)
  const setManualMood = useMoodlyStore((s) => s.setManualMood)
  const updateTypography = useMoodlyStore((s) => s.updateTypography)
  const updateFloatingConfig = useMoodlyStore((s) => s.updateFloatingConfig)
  const setPresentationModeOpen = useMoodlyStore((s) => s.setPresentationModeOpen)
  const setSystemAudioBeatSync = useMoodlyStore((s) => s.setSystemAudioBeatSync)
  const { document: activeLyrics, frame } = useSyncedLyrics()

  const activeMoodId = shared.mood.moodId
  const activeEffect = shared.typography.visualEffect
  const moodRef = useRef<MoodId>(activeMoodId)
  moodRef.current = activeMoodId

  const profile = MOOD_PROFILES[activeMoodId]
  const activeTrack =
    shared.playback.source === 'local' ||
    shared.playback.source === 'spotify' ||
    shared.playback.source === 'system-media'
      ? shared.playback.track
      : null
  const activeTrackId = activeTrack?.id ?? activeLyrics?.trackId ?? null
  const trackChangeSeqRef = useRef({ id: activeTrackId, seq: 0 })
  if (trackChangeSeqRef.current.id !== activeTrackId) {
    trackChangeSeqRef.current = {
      id: activeTrackId,
      seq: trackChangeSeqRef.current.seq + 1
    }
  }

  const primaryText = activeLyrics
    ? frame.activeLine?.text ??
      (frame.isInstrumentalBreak ? '· · ·' : activeLyrics.title ?? activeTrack?.title ?? '· · ·')
    : activeTrack
      ? activeTrack.title
      : profile.specimen.leadLine

  const secondaryText = activeLyrics
    ? frame.nextLine?.text ?? activeLyrics.artist ?? activeTrack?.artists.join(', ') ?? ''
    : activeTrack
      ? activeTrack.artists.join(', ')
      : profile.specimen.echoLine

  // Derive typographic emphasis strictly from lyric text (not 22Hz audio ticks) to prevent font-size jitter.
  const emphasis = detectLyricalEmphasis(primaryText, 0)
  const emphasisRef = useRef(emphasis)
  emphasisRef.current = emphasis
  const typeStyle = computeTypographyStyle(activeMoodId, shared.typography, emphasis)
  const rootVars = moodToCssVariables(activeMoodId) as CSSProperties
  const overlayScale = shared.floating.scale * typeStyle.scale

  const renderKey = activeLyrics
    ? `${activeLyrics.trackId}-${frame.activeIndex}`
    : `${activeMoodId}-${typeStyle.isExperimentalOverride ? 'syne' : 'mood'}`

  useEffect(() => {
    const startEnergy = useMoodlyStore.getState().audioFeatures.energy
    return animateLyricEntrance(leadRef.current, echoRef.current, {
      moodId: activeMoodId,
      emphasis: emphasisRef.current,
      audioEnergy: startEnergy
    })
  }, [renderKey, activeMoodId])

  // Smooth multi-dimensional musical response (energy + brightness + softened crest) at 60fps.
  // Zero React re-renders, zero sudden step jumps, zero aggressive text shaking.
  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    let features = useMoodlyStore.getState().audioFeatures
    const unsubscribe = useMoodlyStore.subscribe((state) => {
      features = state.audioFeatures
    })

    let energySmooth = 0
    let energySlow = 0
    let brightnessSmooth = 0
    let crestSmooth = 0
    let flowPhase = 0
    let idlePhase = 0
    let collapse = 0
    let lastSeenTrackSeq = trackChangeSeqRef.current.seq
    let lastWrapKey = ''
    let lastRibbonOpacity = -1
    let lastNow = performance.now()
    let rafId = 0
    const barHeights = new Float32Array(HARMONIC_BAR_COUNT)
    const lastBarVals = new Float32Array(HARMONIC_BAR_COUNT)

    const tick = (now: number): void => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

      if (trackChangeSeqRef.current.seq !== lastSeenTrackSeq) {
        lastSeenTrackSeq = trackChangeSeqRef.current.seq
        collapse = 1
      }
      collapse *= Math.exp(-dt * 4.6)
      if (collapse < 0.008) collapse = 0
      const openFactor = 1 - collapse

      const { energy, brightness, transientStrength, bpm } = features
      // Asymmetric low-pass smoothing: fluid musical swell up, silky natural release down.
      const energyRate = energy > energySmooth ? 4.2 : 1.9
      energySmooth += (energy - energySmooth) * (1 - Math.exp(-dt * energyRate))
      energySlow += (energySmooth - energySlow) * (1 - Math.exp(-dt * 1.4))
      brightnessSmooth += (brightness - brightnessSmooth) * (1 - Math.exp(-dt * 3.0))

      const crestTarget = Math.min(1, transientStrength * 0.85)
      const crestRate = crestTarget > crestSmooth ? 6.8 : 2.6
      crestSmooth += (crestTarget - crestSmooth) * (1 - Math.exp(-dt * crestRate))

      const tempoHz = bpm !== null && bpm >= 55 && bpm <= 210 ? bpm / 60 : 1.25
      flowPhase += dt * (tempoHz * 0.9 + energySmooth * 0.85 + brightnessSmooth * 0.45)
      idlePhase += dt * 1.35

      const wrapEl = floatWrapRef.current
      if (wrapEl && !reducedMotion) {
        const breatheGain = MOOD_BREATHE_SCALE[moodRef.current]
        const scale = 1 + energySlow * breatheGain + crestSmooth * (breatheGain * 0.45)
        const driftY =
          Math.sin(flowPhase * 1.35) * (0.9 + energySlow * 1.5 + brightnessSmooth * 0.7) -
          energySlow * 1.2
        const nextWrapKey = `${driftY.toFixed(2)}:${scale.toFixed(4)}`
        if (nextWrapKey !== lastWrapKey) {
          lastWrapKey = nextWrapKey
          wrapEl.style.transform = `translate3d(0, ${driftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
        }
      }

      const ribbonEl = eqRibbonRef.current
      if (ribbonEl) {
        // Gentle idle breathing opacity during silence/pause, swelling smoothly with music.
        const idleBreath = 0.24 + Math.sin(idlePhase) * 0.06
        const activePresence = Math.min(0.92, energySmooth * 1.15 + crestSmooth * 0.35)
        const presence = (energySmooth < 0.03 ? idleBreath : Math.max(idleBreath, activePresence)) * openFactor
        if (Math.abs(presence - lastRibbonOpacity) > 0.004) {
          lastRibbonOpacity = presence
          ribbonEl.style.opacity = presence.toFixed(3)
        }
      }

      const center = (HARMONIC_BAR_COUNT - 1) * 0.5
      for (let i = 0; i < HARMONIC_BAR_COUNT; i++) {
        const el = eqBarRefs.current[i]
        if (!el) continue
        const weight = HARMONIC_BAR_WEIGHTS[i] ?? 0.5
        const distNorm = Math.abs(i - center) / center
        // True centre-out travelling wave: center bars lead and outer bars follow smoothly.
        const travellingWave = 0.55 + 0.45 * Math.sin(flowPhase * 2.2 - distNorm * 2.1)
        const idleWave = (0.14 + 0.08 * Math.sin(idlePhase * 1.6 - distNorm * 1.8)) * weight
        const spectralMix =
          energySmooth * (1 - distNorm * 0.42) +
          brightnessSmooth * (0.35 + distNorm * 0.65) * 0.72 +
          crestSmooth * (0.48 - distNorm * 0.2)
        const activeTarget = Math.min(1, Math.max(0.1, spectralMix * weight * travellingWave * 1.05))
        const target = Math.max(0.06, Math.max(idleWave, activeTarget) * openFactor)
        const cur = barHeights[i] ?? 0.08
        const next = cur + (target - cur) * (1 - Math.exp(-dt * (target > cur ? 9.5 : 4.2)))
        barHeights[i] = next
        if (Math.abs(next - (lastBarVals[i] ?? 0)) > 0.003) {
          lastBarVals[i] = next
          el.style.transform = `scaleY(${next.toFixed(3)})`
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(tick)
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
      unsubscribe()
    }
  }, [])

  const lyricStyle: CSSProperties = {
    fontFamily: typeStyle.cssFontFamily,
    fontWeight: typeStyle.fontWeight,
    fontStyle: typeStyle.fontStyle,
    fontVariationSettings: typeStyle.fontVariationSettings,
    letterSpacing: `${typeStyle.letterSpacingEm}em`,
    lineHeight: typeStyle.lineHeight,
    textTransform: typeStyle.textTransform,
    fontSize: `calc(clamp(1.85rem, 5vw, 3.6rem) * ${overlayScale})`,
    color: 'var(--mood-ink)',
    opacity: shared.floating.opacity
  }

  const showControls = hovered && !shared.floating.clickThrough

  return (
    <div
      style={rootVars}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-transparent px-6 py-4"
    >
      {shared.typography.ambienceEnabled ? (
        <MoodAmbienceCanvas
          moodId={activeMoodId}
          variant="floating"
          visualEffect={activeEffect}
          intensity={shared.typography.ambienceIntensity}
          opacity={shared.floating.opacity}
        />
      ) : null}

      <div
        className={`app-drag absolute inset-x-4 top-2 z-20 flex items-center justify-between transition-opacity duration-200 ${
          showControls ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <span className="font-mono-ui floating-lyric-shadow text-[9px] tracking-[0.22em] text-[var(--mood-ink)]/80">
          {profile.index} · {profile.label.toUpperCase()}
        </span>

        <div className="app-no-drag flex items-center gap-4">
          <button
            type="button"
            onClick={() => void setSystemAudioBeatSync(!shared.systemAudioBeatSync)}
            title="Capture Windows output audio in memory for live music-reactive visuals (Spotify Free / desktop apps)"
            className={`font-mono-ui floating-lyric-shadow cursor-pointer text-[9px] tracking-[0.2em] transition-colors ${
              shared.systemAudioBeatSync
                ? 'text-[var(--mood-accent)]'
                : 'text-[var(--mood-ink)]/85 hover:text-[var(--mood-accent)]'
            }`}
          >
            {shared.systemAudioBeatSync ? 'REACTIVE ON' : 'REACTIVE'}
          </button>
          <button
            type="button"
            onClick={() => void updateFloatingConfig({ clickThrough: true })}
            className="font-mono-ui floating-lyric-shadow cursor-pointer text-[9px] tracking-[0.2em] text-[var(--mood-ink)]/85 hover:text-[var(--mood-accent)]"
          >
            LOCK
          </button>
          <button
            type="button"
            onClick={() => void setPresentationModeOpen('floating', false)}
            aria-label="Close floating overlay"
            className="font-mono-ui floating-lyric-shadow cursor-pointer text-[11px] text-[var(--mood-ink)]/85 hover:text-[var(--mood-accent)]"
          >
            ×
          </button>
        </div>
      </div>

      <div
        ref={floatWrapRef}
        className="relative z-10 flex flex-col items-center will-change-transform"
      >
        <div
          key={renderKey}
          className="app-drag floating-lyric-shadow flex flex-col items-center text-center"
        >
          <p
            ref={leadRef}
            className={`m-0 text-balance ${
              activeEffect === 'gamer'
                ? 'moodly-effect-gamer'
                : activeEffect === 'cartoon'
                  ? 'moodly-effect-cartoon'
                  : ''
            }`}
            style={lyricStyle}
          >
            {primaryText}
          </p>
          {secondaryText ? (
            <p
              ref={echoRef}
              className={`font-mono-ui mt-2 text-[10px] tracking-[0.2em] ${
                activeEffect === 'gamer'
                  ? 'moodly-effect-gamer-echo'
                  : activeEffect === 'cartoon'
                    ? 'moodly-effect-cartoon-echo'
                    : 'text-[var(--mood-ink)]/70'
              }`}
              style={{ opacity: Math.min(0.92, shared.floating.opacity) }}
            >
              {secondaryText}
            </p>
          ) : null}
        </div>
        <div
          ref={eqRibbonRef}
          aria-hidden="true"
          className="mt-3 flex h-4 items-center justify-center gap-1.5"
          style={{ opacity: 0 }}
        >
          {HARMONIC_BAR_WEIGHTS.map((_w, i) => (
            <span
              key={i}
              ref={(el) => {
                eqBarRefs.current[i] = el
              }}
              className={`block h-full origin-center rounded-full will-change-transform ${
                activeEffect === 'gamer'
                  ? i % 2 === 0
                    ? 'w-[2.5px] bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]'
                    : 'w-[2.5px] bg-[#ff2e93] shadow-[0_0_8px_#ff2e93]'
                  : activeEffect === 'cartoon'
                    ? 'w-[5px] border border-[#0b0b12] bg-[#ffdd33] shadow-[1.5px_1.5px_0_#0b0b12]'
                    : 'w-[2px] bg-[var(--mood-accent)]'
              }`}
              style={{ transform: 'scaleY(0.12)' }}
            />
          ))}
        </div>
      </div>

      {/* Slim auto-hiding control strip (mood, effects, ambience, intensity) shown on hover only */}
      <div
        aria-label="Floating quick controls"
        className={`app-no-drag absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-t from-black/60 via-black/30 to-transparent px-4 pb-2 pt-3 transition-opacity duration-200 ${
          showControls ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="flex items-center gap-2.5" role="group" aria-label="Quick mood selector">
          <button
            type="button"
            onClick={() => void setManualMood(null)}
            className={`font-mono-ui floating-lyric-shadow cursor-pointer border-b pb-0.5 text-[9px] tracking-[0.14em] transition-colors ${
              shared.mood.manualOverride === null
                ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                : 'border-transparent text-[var(--mood-ink)]/65 hover:text-[var(--mood-ink)]'
            }`}
          >
            AUTO
          </button>
          {MOOD_LIST.map((mood) => {
            const active = mood.id === activeMoodId && shared.mood.manualOverride !== null
            return (
              <button
                key={mood.id}
                type="button"
                title={mood.label}
                onClick={() => void setManualMood(mood.id)}
                className={`font-mono-ui floating-lyric-shadow cursor-pointer border-b pb-0.5 text-[9px] tracking-[0.12em] transition-colors ${
                  active
                    ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                    : 'border-transparent text-[var(--mood-ink)]/60 hover:text-[var(--mood-ink)]'
                }`}
              >
                {SHORT_MOOD_LABELS[mood.id]}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2.5" role="group" aria-label="Quick effect selector">
          {VISUAL_EFFECT_MODES.map((effect) => {
            const active = activeEffect === effect
            return (
              <button
                key={effect}
                type="button"
                onClick={() => void updateTypography({ visualEffect: effect })}
                className={`font-mono-ui floating-lyric-shadow cursor-pointer border-b pb-0.5 text-[9px] tracking-[0.13em] transition-colors ${
                  active
                    ? effect === 'gamer'
                      ? 'border-[#00f0ff] text-[#00f0ff]'
                      : effect === 'cartoon'
                        ? 'border-[#ffdd33] text-[#ffdd33]'
                        : 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                    : 'border-transparent text-[var(--mood-ink)]/60 hover:text-[var(--mood-ink)]'
                }`}
              >
                {effect.toUpperCase()}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              void updateTypography({ ambienceEnabled: !shared.typography.ambienceEnabled })
            }
            title="Toggle mood ambience"
            className={`font-mono-ui floating-lyric-shadow cursor-pointer border-b pb-0.5 text-[9px] tracking-[0.13em] transition-colors ${
              shared.typography.ambienceEnabled
                ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                : 'border-transparent text-[var(--mood-ink)]/60 hover:text-[var(--mood-ink)]'
            }`}
          >
            AMB
          </button>
          <input
            type="range"
            aria-label="Floating ambience intensity"
            title={`Ambience intensity ${Math.round(shared.typography.ambienceIntensity * 100)}%`}
            min={0.25}
            max={1}
            step={0.05}
            value={shared.typography.ambienceIntensity}
            onChange={(e) => void updateTypography({ ambienceIntensity: Number(e.target.value) })}
            className="moodly-slider"
            style={{ width: '48px' }}
          />
        </div>
      </div>
    </div>
  )
}
