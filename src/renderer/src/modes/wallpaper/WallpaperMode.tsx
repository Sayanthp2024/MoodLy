import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { MOOD_PROFILES } from '@shared/index'
import { StageAtmosphere } from '../../components/StageAtmosphere'
import { useSyncedLyrics } from '../../lyrics'
import { useMoodlyStore } from '../../store/useMoodlyStore'
import { computeTypographyStyle, moodToCssVariables } from '../../typography'

/**
 * Wallpaper Mode: full-screen immersive typographic canvas.
 * Synchronizes live with Player & Floating modes via the shared playback anchor.
 */
export function WallpaperMode() {
  const [showExitHint, setShowExitHint] = useState(true)
  const hideTimerRef = useRef<number | null>(null)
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
        (activeLyrics?.format === 'lrc' || shared.playback.source === 'local')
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
  const profile = MOOD_PROFILES[activeMoodId]
  const typeStyle = computeTypographyStyle(activeMoodId, shared.typography, 'accent')
  const rootVars = moodToCssVariables(activeMoodId) as CSSProperties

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

  const activeTrack = shared.playback.source === 'local' ? shared.playback.track : null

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

  const renderKey = activeLyrics
    ? `${activeLyrics.trackId}-${frame.activeIndex}`
    : `${activeMoodId}-${typeStyle.isExperimentalOverride ? 'syne' : 'mood'}`

  return (
    <div
      style={rootVars}
      onMouseMove={revealHintBriefly}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[var(--mood-bg)] text-[var(--mood-ink)] transition-colors duration-1000"
    >
      <StageAtmosphere variant="wallpaper" />

      <div
        className={`absolute inset-x-10 top-8 z-20 flex items-center justify-between transition-opacity duration-500 ${
          showExitHint ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <span className="font-mono-ui text-[10px] tracking-[0.24em] text-[var(--mood-muted)]">
          MOODLY · WALLPAPER · {profile.label.toUpperCase()}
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
        <h1 className="moodly-stage-enter m-0 text-balance" style={heroStyle}>
          {heroText}
        </h1>
        {echoText ? (
          <p
            className="moodly-echo-enter mt-8 max-w-[42ch] text-[clamp(1.25rem,2.4vw,2.2rem)] text-[var(--mood-muted)]"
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
