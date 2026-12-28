import { useState, type CSSProperties } from 'react'
import { MOOD_PROFILES } from '@shared/index'
import { useSyncedLyrics } from '../../lyrics'
import { useMoodlyStore } from '../../store/useMoodlyStore'
import { computeTypographyStyle, moodToCssVariables } from '../../typography'

/**
 * Floating Mode: transparent, frameless, always-on-top lyric overlay.
 * Synchronizes frame-accurately with Player and Wallpaper via the shared playback anchor.
 */
export function FloatingMode() {
  const [hovered, setHovered] = useState(false)
  const shared = useMoodlyStore((s) => s.shared)
  const updateFloatingConfig = useMoodlyStore((s) => s.updateFloatingConfig)
  const setPresentationModeOpen = useMoodlyStore((s) => s.setPresentationModeOpen)
  const { document: activeLyrics, frame } = useSyncedLyrics()

  const activeMoodId = shared.mood.moodId
  const profile = MOOD_PROFILES[activeMoodId]
  const typeStyle = computeTypographyStyle(activeMoodId, shared.typography, 'steady')
  const rootVars = moodToCssVariables(activeMoodId) as CSSProperties

  const overlayScale = shared.floating.scale * typeStyle.scale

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

  const activeTrack = shared.playback.source === 'local' ? shared.playback.track : null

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

  const renderKey = activeLyrics
    ? `${activeLyrics.trackId}-${frame.activeIndex}`
    : `${activeMoodId}-${typeStyle.isExperimentalOverride ? 'syne' : 'mood'}`

  return (
    <div
      style={rootVars}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative flex h-full w-full flex-col items-center justify-center bg-transparent px-6 py-4"
    >
      <div
        className={`app-drag absolute inset-x-4 top-2 flex items-center justify-between transition-opacity duration-200 ${
          showControls ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <span className="font-mono-ui floating-lyric-shadow text-[9px] tracking-[0.22em] text-[var(--mood-ink)]/80">
          {profile.index} · {profile.label.toUpperCase()}
        </span>

        <div className="app-no-drag flex items-center gap-4">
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
        key={renderKey}
        className="app-drag moodly-stage-enter floating-lyric-shadow flex flex-col items-center text-center"
      >
        <p className="m-0 text-balance" style={lyricStyle}>
          {primaryText}
        </p>
        {secondaryText ? (
          <p
            className="font-mono-ui mt-2 text-[10px] tracking-[0.2em] text-[var(--mood-ink)]/70"
            style={{ opacity: Math.min(0.85, shared.floating.opacity) }}
          >
            {secondaryText}
          </p>
        ) : null}
      </div>
    </div>
  )
}
