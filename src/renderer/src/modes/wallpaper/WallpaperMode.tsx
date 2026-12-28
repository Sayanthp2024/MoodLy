import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { detectLyricalEmphasis, MOOD_PROFILES } from '@shared/index'
import { animateLyricEntrance } from '../../animation'
import { MoodAmbienceCanvas } from '../../components/MoodAmbienceCanvas'
import { useSyncedLyrics } from '../../lyrics'
import { useMoodlyStore } from '../../store/useMoodlyStore'
import { computeTypographyStyle, moodToCssVariables } from '../../typography'
import { MoodShaderCanvas } from './MoodShaderCanvas'

/**
 * Wallpaper Mode: full-screen immersive visualizer pairing a mood-reactive
 * Three.js GLSL flowing pigment field with GSAP-choreographed kinetic typography.
 */
export function WallpaperMode() {
  const [showExitHint, setShowExitHint] = useState(true)
  const hideTimerRef = useRef<number | null>(null)
  const leadRef = useRef<HTMLHeadingElement | null>(null)
  const echoRef = useRef<HTMLParagraphElement | null>(null)

  const shared = useMoodlyStore((s) => s.shared)
  const setPresentationModeOpen = useMoodlyStore((s) => s.setPresentationModeOpen)
  const controlPlayback = useMoodlyStore((s) => s.controlPlayback)
  const { document: activeLyrics, frame, isPlaying } = useSyncedLyrics()

  const revealHintBriefly = (): void => {
    setShowExitHint(true)
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current)
    }
    hideTimerRef.current = window.setTimeout(() => {
      setShowExitHint(false)
    }, 2800)
  }

  useEffect(() => {
    revealHintBriefly()
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        void setPresentationModeOpen('wallpaper', false)
      } else if (
        event.code === 'Space' &&
        (activeLyrics?.format === 'lrc' ||
          shared.playback.source === 'local' ||
          shared.playback.source === 'spotify' ||
          shared.playback.source === 'system-media')
      ) {
        event.preventDefault()
        void controlPlayback({ action: isPlaying ? 'pause' : 'play' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current)
      }
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [setPresentationModeOpen, activeLyrics, shared.playback.source, isPlaying, controlPlayback])

  const activeMoodId = shared.mood.moodId
  const activeEffect = shared.typography.visualEffect
  const profile = MOOD_PROFILES[activeMoodId]
  const activeTrack =
    shared.playback.source === 'local' ||
    shared.playback.source === 'spotify' ||
    shared.playback.source === 'system-media'
      ? shared.playback.track
      : null

  const heroText = activeLyrics
    ? frame.activeLine?.text ??
      (frame.isInstrumentalBreak ? '· · ·' : activeLyrics.title ?? activeTrack?.title ?? '· · ·')
    : activeTrack
      ? activeTrack.title
      : profile.specimen.leadLine

  const echoText = activeLyrics
    ? frame.nextLine?.text ??
      (activeLyrics.artist
        ? `— ${activeLyrics.artist}`
        : activeTrack && activeTrack.artists.length > 0
          ? `— ${activeTrack.artists.join(', ')}`
          : '')
    : activeTrack
      ? activeTrack.artists.join(', ')
      : profile.specimen.echoLine

  // Derive emphasis strictly from lyric text so 22Hz audio ticks never re-render or snap font-size.
  const emphasis = detectLyricalEmphasis(heroText, 0)
  const emphasisRef = useRef(emphasis)
  emphasisRef.current = emphasis
  const typeStyle = computeTypographyStyle(activeMoodId, shared.typography, emphasis)
  const rootVars = moodToCssVariables(activeMoodId) as CSSProperties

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

  const heroStyle: CSSProperties = {
    fontFamily: typeStyle.cssFontFamily,
    fontWeight: typeStyle.fontWeight,
    fontStyle: typeStyle.fontStyle,
    fontVariationSettings: typeStyle.fontVariationSettings,
    letterSpacing: `${typeStyle.letterSpacingEm}em`,
    lineHeight: typeStyle.lineHeight,
    textTransform: typeStyle.textTransform,
    fontSize: `calc(clamp(3.8rem, 10.6vw, 10rem) * ${Math.min(1.22, typeStyle.scale)})`,
    color: 'var(--mood-ink)'
  }

  return (
    <div
      style={rootVars}
      onMouseMove={revealHintBriefly}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[var(--mood-bg)] text-[var(--mood-ink)]"
    >
      <MoodShaderCanvas moodId={activeMoodId} visualEffect={activeEffect} />
      {shared.typography.ambienceEnabled ? (
        <MoodAmbienceCanvas
          moodId={activeMoodId}
          variant="wallpaper"
          visualEffect={activeEffect}
        />
      ) : null}
      {activeEffect === 'gamer' ? (
        <>
          <div className="moodly-gamer-scanlines pointer-events-none absolute inset-0 z-[5]" aria-hidden="true" />
          <div className="pointer-events-none absolute left-6 top-6 z-10 h-6 w-6 border-l-2 border-t-2 border-[#00f0ff]/65" aria-hidden="true" />
          <div className="pointer-events-none absolute right-6 top-6 z-10 h-6 w-6 border-r-2 border-t-2 border-[#ff2e93]/65" aria-hidden="true" />
          <div className="pointer-events-none absolute bottom-6 left-6 z-10 h-6 w-6 border-b-2 border-l-2 border-[#ff2e93]/65" aria-hidden="true" />
          <div className="pointer-events-none absolute bottom-6 right-6 z-10 h-6 w-6 border-b-2 border-r-2 border-[#00f0ff]/65" aria-hidden="true" />
        </>
      ) : null}
      {activeEffect === 'cartoon' ? (
        <div className="moodly-cartoon-halftone pointer-events-none absolute inset-0 z-[5]" aria-hidden="true" />
      ) : null}

      <div
        className={`absolute inset-x-10 top-8 z-20 flex items-center justify-between transition-opacity duration-500 ${
          showExitHint ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <span className="font-mono-ui text-[10px] tracking-[0.24em] text-[var(--mood-muted)]">
          MOODLY · WALLPAPER · {profile.label.toUpperCase()}
          {shared.mood.source === 'auto-fused'
            ? ` · AUTO ${Math.round(shared.mood.autoConfidence * 100)}%`
            : ''}
          {activeLyrics?.title ? ` · ${activeLyrics.title.toUpperCase()}` : ''}
        </span>
        <button
          type="button"
          onClick={() => void setPresentationModeOpen('wallpaper', false)}
          className="font-mono-ui cursor-pointer border-b border-[var(--mood-accent)] pb-0.5 text-[10px] tracking-[0.22em] text-[var(--mood-ink)] transition-opacity hover:opacity-80"
        >
          ESC · EXIT
        </button>
      </div>

      <main
        key={renderKey}
        className="relative z-10 flex max-w-[90vw] flex-col items-center text-center"
      >
        <h1
          ref={leadRef}
          className={`m-0 text-balance ${
            activeEffect === 'gamer'
              ? 'moodly-effect-gamer'
              : activeEffect === 'cartoon'
                ? 'moodly-effect-cartoon'
                : ''
          }`}
          style={heroStyle}
        >
          {heroText}
        </h1>
        {echoText ? (
          <p
            ref={echoRef}
            className={`mt-8 max-w-[42ch] text-[clamp(1.25rem,2.4vw,2.2rem)] ${
              activeEffect === 'gamer'
                ? 'moodly-effect-gamer-echo'
                : activeEffect === 'cartoon'
                  ? 'moodly-effect-cartoon-echo'
                  : 'text-[var(--mood-muted)]'
            }`}
            style={{
              fontFamily: typeStyle.cssFontFamily,
              fontStyle: typeStyle.supportsItalic ? 'italic' : 'normal',
              letterSpacing: `${Math.max(-0.02, typeStyle.letterSpacingEm)}em`
            }}
          >
            {echoText}
          </p>
        ) : null}
      </main>

      {activeLyrics?.format === 'lrc' ? (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[2px] bg-white/[0.06]"
          aria-hidden="true"
        >
          <div
            className="h-full bg-[var(--mood-accent)] transition-[width] duration-75"
            style={{ width: `${Math.round(frame.lineProgress * 100)}%` }}
          />
        </div>
      ) : null}
    </div>
  )
}
