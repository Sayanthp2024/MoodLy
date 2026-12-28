import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { detectLyricalEmphasis, MOOD_PROFILES, type MoodId } from '@shared/index'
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
    let lastNow = performance.now()
    let rafId = 0
    const barHeights = new Float32Array(HARMONIC_BAR_COUNT)

    const tick = (now: number): void => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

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

      const wrapEl = floatWrapRef.current
      if (wrapEl) {
        if (reducedMotion) {
          wrapEl.style.transform = ''
        } else {
          // Calm, restrained floating drift driven by sustained song energy & gentle harmonic sway.
          const breatheGain = MOOD_BREATHE_SCALE[moodRef.current]
          const scale = 1 + energySlow * breatheGain + crestSmooth * (breatheGain * 0.45)
          const driftY =
            Math.sin(flowPhase * 1.35) * (0.9 + energySlow * 1.5 + brightnessSmooth * 0.7) -
            energySlow * 1.2
          wrapEl.style.transform = `translate3d(0, ${driftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
        }
      }

      const ribbonEl = eqRibbonRef.current
      if (ribbonEl) {
        const presence = Math.min(0.92, energySmooth * 1.15 + crestSmooth * 0.35)
        ribbonEl.style.opacity = presence > 0.035 ? presence.toFixed(3) : '0'
      }

      const center = (HARMONIC_BAR_COUNT - 1) * 0.5
      for (let i = 0; i < HARMONIC_BAR_COUNT; i++) {
        const el = eqBarRefs.current[i]
        if (!el) continue
        const weight = HARMONIC_BAR_WEIGHTS[i] ?? 0.5
        const distNorm = Math.abs(i - center) / center
        // Center bars track bass/sustained body; outer bars shimmer with vocal brightness & air.
        const harmonic = 0.55 + 0.45 * Math.sin(flowPhase * (2.1 + distNorm * 1.4) + i * 0.72)
        const spectralMix =
          energySmooth * (1 - distNorm * 0.45) +
          brightnessSmooth * (0.35 + distNorm * 0.65) * 0.72 +
          crestSmooth * (0.48 - distNorm * 0.2)
        const target = Math.min(1, Math.max(0.08, spectralMix * weight * harmonic * 1.05))
        const cur = barHeights[i] ?? 0.08
        const next = cur + (target - cur) * (1 - Math.exp(-dt * (target > cur ? 9.5 : 4.2)))
        barHeights[i] = next
        el.style.transform = `scaleY(${next.toFixed(3)})`
      }

      rafId = window.requestAnimationFrame(tick)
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
    </div>
  )
}
