import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  detectLyricalEmphasis,
  formatTimestampMs,
  MOOD_LIST,
  MOOD_PROFILES,
  type MoodId
} from '@shared/index'
import { animateLyricEntrance } from '../../animation'
import { AudioTray } from '../../components/AudioTray'
import { LyricsTray } from '../../components/LyricsTray'
import { MoodAmbienceCanvas } from '../../components/MoodAmbienceCanvas'
import { SpotifyTray } from '../../components/SpotifyTray'
import { StageAtmosphere } from '../../components/StageAtmosphere'
import { useLocalAudioController, useSystemAudioBeatListener } from '../../integrations'
import { useSyncedLyrics } from '../../lyrics'
import { useAutoMoodEngine } from '../../mood/useAutoMoodEngine'
import { useMoodlyStore } from '../../store/useMoodlyStore'
import { computeTypographyStyle, moodToCssVariables } from '../../typography'

type OpenTray = 'none' | 'audio' | 'spotify' | 'lyrics' | 'effects' | 'typography'

const EFFECT_DESCRIPTIONS = {
  cinema: 'FILM ATMOSPHERE',
  gamer: 'NEON GRID · RGB SPLIT',
  cartoon: 'SPEED LINES · HALFTONE'
} as const

function CaptionButton({
  label,
  onClick,
  danger = false,
  children
}: {
  readonly label: string
  readonly onClick: () => void
  readonly danger?: boolean
  readonly children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`app-no-drag flex h-8 w-10 items-center justify-center transition-colors duration-150 ${
        danger
          ? 'text-[var(--mood-muted)] hover:bg-[#b4232d]/85 hover:text-white'
          : 'text-[var(--mood-muted)] hover:bg-white/[0.06] hover:text-[var(--mood-ink)]'
      }`}
    >
      {children}
    </button>
  )
}

export function PlayerMode() {
  useLocalAudioController()
  useSystemAudioBeatListener()
  useAutoMoodEngine()

  const leadRef = useRef<HTMLHeadingElement | null>(null)
  const echoRef = useRef<HTMLParagraphElement | null>(null)
  const [openTray, setOpenTray] = useState<OpenTray>('none')
  const shared = useMoodlyStore((s) => s.shared)
  const appInfo = useMoodlyStore((s) => s.appInfo)
  const ipcError = useMoodlyStore((s) => s.ipcError)
  const audioFeatures = useMoodlyStore((s) => s.audioFeatures)
  const lyricsLookupStatus = useMoodlyStore((s) => s.lyricsLookupStatus)
  const fetchLyricsOnlineNow = useMoodlyStore((s) => s.fetchLyricsOnlineNow)
  const setManualMood = useMoodlyStore((s) => s.setManualMood)
  const updateTypography = useMoodlyStore((s) => s.updateTypography)
  const resetTypography = useMoodlyStore((s) => s.resetTypography)
  const setSystemAudioBeatSync = useMoodlyStore((s) => s.setSystemAudioBeatSync)
  const updateFloatingConfig = useMoodlyStore((s) => s.updateFloatingConfig)
  const setPresentationModeOpen = useMoodlyStore((s) => s.setPresentationModeOpen)
  const performWindowAction = useMoodlyStore((s) => s.performWindowAction)
  const setLyricsOffset = useMoodlyStore((s) => s.setLyricsOffset)
  const controlPlayback = useMoodlyStore((s) => s.controlPlayback)

  const { document: activeLyrics, positionMs, frame, isPlaying } = useSyncedLyrics()

  const isLocalActive = shared.playback.source === 'local' && shared.playback.track !== null
  const isSpotifyActive = shared.playback.source === 'spotify' && shared.playback.track !== null
  const isSystemMediaActive =
    shared.playback.source === 'system-media' && shared.playback.track !== null
  const activeTrack =
    isLocalActive || isSpotifyActive || isSystemMediaActive ? shared.playback.track : null
  const isLrcActive = activeLyrics?.format === 'lrc'
  const isPlainActive = activeLyrics?.format === 'plain'
  const canTransport = isLocalActive || isSpotifyActive || isSystemMediaActive || isLrcActive

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.code !== 'Space') {
        return
      }
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return
      }
      if (canTransport) {
        event.preventDefault()
        void controlPlayback({ action: isPlaying ? 'pause' : 'play' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [canTransport, isPlaying, controlPlayback])

  const activeMoodId: MoodId = shared.mood.moodId
  const profile = MOOD_PROFILES[activeMoodId]
  const currentLeadText = isLrcActive
    ? frame.activeLine?.text ?? ''
    : activeTrack
      ? activeTrack.title
      : profile.specimen.leadLine
  // Derive typographic emphasis strictly from lyric structure so live audio never snaps font-size mid-line.
  const emphasis = detectLyricalEmphasis(currentLeadText, 0)
  const emphasisRef = useRef(emphasis)
  emphasisRef.current = emphasis
  const energyRef = useRef(isLocalActive ? audioFeatures.energy : 0)
  energyRef.current = isLocalActive ? audioFeatures.energy : 0
  const typeStyle = computeTypographyStyle(activeMoodId, shared.typography, emphasis)
  const echoStyle = computeTypographyStyle(activeMoodId, shared.typography, 'whisper')
  const rootVars = moodToCssVariables(activeMoodId) as CSSProperties

  const cueAnimationKey = isLrcActive
    ? frame.activeLine?.id ?? `gap-${frame.activeIndex}`
    : activeTrack
      ? activeTrack.id
      : `${activeMoodId}-${typeStyle.isExperimentalOverride ? 'syne' : 'mood'}`

  useEffect(() => {
    return animateLyricEntrance(leadRef.current, echoRef.current, {
      moodId: activeMoodId,
      emphasis: emphasisRef.current,
      audioEnergy: energyRef.current
    })
  }, [cueAnimationKey, activeMoodId])

  const leadInlineStyle: CSSProperties = {
    fontFamily: typeStyle.cssFontFamily,
    fontWeight: typeStyle.fontWeight,
    fontStyle: typeStyle.fontStyle,
    fontVariationSettings: typeStyle.fontVariationSettings,
    letterSpacing: `${typeStyle.letterSpacingEm}em`,
    lineHeight: typeStyle.lineHeight,
    textTransform: typeStyle.textTransform,
    fontSize: `calc(clamp(2.8rem, 7.6vw, 6.8rem) * ${typeStyle.scale})`,
    color: 'var(--mood-ink)',
    transition:
      'font-size 360ms var(--mood-ease), letter-spacing 360ms var(--mood-ease), color 700ms var(--mood-ease)'
  }

  const echoInlineStyle: CSSProperties = {
    fontFamily: echoStyle.cssFontFamily,
    fontWeight: Math.max(300, echoStyle.fontWeight - (echoStyle.supportsVariableWeight ? 100 : 0)),
    fontStyle: echoStyle.supportsItalic ? 'italic' : 'normal',
    fontVariationSettings: echoStyle.supportsVariableWeight
      ? `'wght' ${Math.max(echoStyle.weightRange[0], echoStyle.fontWeight - 100)}`
      : echoStyle.fontVariationSettings,
    letterSpacing: `${echoStyle.letterSpacingEm}em`,
    lineHeight: 1.08,
    textTransform: 'none',
    fontSize: `calc(clamp(1.15rem, 2.3vw, 2.1rem) * ${Math.min(1.15, typeStyle.scale)})`,
    color: 'var(--mood-muted)'
  }

  const [minW, maxW] = typeStyle.weightRange
  const unlockShortcut = appInfo?.unlockShortcut.replace('CommandOrControl', 'Ctrl') ?? 'Ctrl+Shift+M'
  const totalDurationMs = shared.playback.durationMs || activeLyrics?.durationMs || 0

  const headerContextLabel = activeTrack
    ? `${activeTrack.title}${activeTrack.artists.length > 0 ? ` — ${activeTrack.artists.join(', ')}` : ''}`.toUpperCase()
    : activeLyrics
      ? `${activeLyrics.title ?? 'UNTITLED'}${activeLyrics.artist ? ` — ${activeLyrics.artist}` : ''}`.toUpperCase()
      : profile.motion.name.toUpperCase()

  const activeEffect = shared.typography.visualEffect
  const leadEffectClass =
    activeEffect === 'gamer'
      ? 'moodly-effect-gamer'
      : activeEffect === 'cartoon'
        ? 'moodly-effect-cartoon'
        : ''
  const echoEffectClass =
    activeEffect === 'gamer'
      ? 'moodly-effect-gamer-echo'
      : activeEffect === 'cartoon'
        ? 'moodly-effect-cartoon-echo'
        : ''

  const systemMediaStatus = useMoodlyStore((s) => s.systemMediaStatus)

  const sourceBadge = isSystemMediaActive
    ? `${(systemMediaStatus.sourceLabel ?? 'LIVE').toUpperCase()} · ${isPlaying ? 'PLAYING' : 'PAUSED'}`
    : isSpotifyActive
      ? `SPOTIFY · ${isPlaying ? 'PLAYING' : 'PAUSED'}`
      : isLocalActive
        ? `LOCAL · ${activeTrack?.localFormat?.toUpperCase() ?? 'AUDIO'}${
            audioFeatures.bpm !== null ? ` · ${audioFeatures.bpm} BPM` : ''
          }`
        : isLrcActive
          ? 'LRC PREVIEW CLOCK'
          : isPlainActive
            ? 'PLAIN TEXT · UNSYNCED'
            : shared.mood.source === 'auto-fused'
              ? `AUTO · ${Math.round(shared.mood.autoConfidence * 100)}%`
              : shared.mood.source.toUpperCase()

  return (
    <div
      style={rootVars}
      className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--mood-bg)] text-[var(--mood-ink)] transition-colors duration-700"
    >
      <StageAtmosphere variant="player" />
      {shared.typography.ambienceEnabled ? (
        <MoodAmbienceCanvas
          moodId={activeMoodId}
          variant="player"
          visualEffect={activeEffect}
          intensity={shared.typography.ambienceIntensity}
        />
      ) : null}
      {activeEffect === 'gamer' ? (
        <>
          <div className="moodly-gamer-scanlines pointer-events-none absolute inset-0 z-[5]" aria-hidden="true" />
          <div className="pointer-events-none absolute left-5 top-14 z-10 h-5 w-5 border-l-2 border-t-2 border-[#00f0ff]/65" aria-hidden="true" />
          <div className="pointer-events-none absolute right-5 top-14 z-10 h-5 w-5 border-r-2 border-t-2 border-[#ff2e93]/65" aria-hidden="true" />
          <div className="pointer-events-none absolute bottom-16 left-5 z-10 h-5 w-5 border-b-2 border-l-2 border-[#ff2e93]/65" aria-hidden="true" />
          <div className="pointer-events-none absolute bottom-16 right-5 z-10 h-5 w-5 border-b-2 border-r-2 border-[#00f0ff]/65" aria-hidden="true" />
        </>
      ) : null}
      {activeEffect === 'cartoon' ? (
        <div className="moodly-cartoon-halftone pointer-events-none absolute inset-0 z-[5]" aria-hidden="true" />
      ) : null}

      {/* Ultra-minimal frameless drag chrome */}
      <header className="app-drag relative z-20 flex h-12 shrink-0 items-center justify-between border-b border-white/[0.07] bg-[var(--mood-bg)]/88 pl-6 pr-2">
        <div className="flex items-baseline gap-4">
          <span className="font-wordmark text-[15px] font-extrabold tracking-[0.14em] text-[var(--mood-ink)]">
            MOODLY
          </span>
          <span className="font-mono-ui text-[10px] tracking-[0.2em] text-[var(--mood-muted)]">
            STAGE 05 · MOTION
          </span>
        </div>

        <nav className="app-no-drag flex items-center gap-6 pr-4" aria-label="Presentation modes">
          <span className="font-mono-ui border-b border-[var(--mood-accent)] pb-0.5 text-[10px] tracking-[0.2em] text-[var(--mood-ink)]">
            PLAYER
          </span>
          <button
            type="button"
            onClick={() => void setPresentationModeOpen('floating', !shared.windows.floatingOpen)}
            className={`font-mono-ui cursor-pointer border-b pb-0.5 text-[10px] tracking-[0.2em] transition-colors ${
              shared.windows.floatingOpen
                ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
            }`}
          >
            {shared.windows.floatingOpen ? 'FLOATING · ON' : 'FLOATING'}
          </button>
          <button
            type="button"
            onClick={() => void setPresentationModeOpen('wallpaper', !shared.windows.wallpaperOpen)}
            className={`font-mono-ui cursor-pointer border-b pb-0.5 text-[10px] tracking-[0.2em] transition-colors ${
              shared.windows.wallpaperOpen
                ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
            }`}
          >
            {shared.windows.wallpaperOpen ? 'WALLPAPER · ON' : 'WALLPAPER'}
          </button>
        </nav>

        <div className="flex items-center">
          <CaptionButton
            label="Minimize window"
            onClick={() => void performWindowAction('player', 'minimize')}
          >
            <svg width="10" height="1" viewBox="0 0 10 1" fill="currentColor" aria-hidden="true">
              <rect width="10" height="1" />
            </svg>
          </CaptionButton>
          <CaptionButton
            label={shared.windows.playerMaximized ? 'Restore window' : 'Maximize window'}
            onClick={() => void performWindowAction('player', 'toggle-maximize')}
          >
            {shared.windows.playerMaximized ? (
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true">
                <rect x="0.5" y="2.5" width="7" height="7" />
                <path d="M2.5 2.5V0.5H9.5V7.5H7.5" />
              </svg>
            ) : (
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true">
                <rect x="0.5" y="0.5" width="9" height="9" />
              </svg>
            )}
          </CaptionButton>
          <CaptionButton
            label="Close MOODLY"
            danger
            onClick={() => void performWindowAction('player', 'close')}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden="true">
              <path d="M1 1L9 9M9 1L1 9" />
            </svg>
          </CaptionButton>
        </div>
      </header>

      {/* Center cinematic typographic stage */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col justify-between px-10 pb-6 pt-7 md:px-16">
        <div className="flex items-center justify-between gap-4">
          <div className="font-mono-ui flex min-w-0 items-center gap-3 text-[10px] tracking-[0.22em] text-[var(--mood-muted)]">
            {activeTrack?.artworkUrl ? (
              <img
                src={activeTrack.artworkUrl}
                alt={activeTrack.album ?? activeTrack.title}
                className="h-9 w-9 shrink-0 border border-white/[0.14] object-cover"
              />
            ) : null}
            <span className="text-[var(--mood-accent)]">{profile.index} / 06</span>
            <span>·</span>
            <span>{profile.label.toUpperCase()}</span>
            <span>·</span>
            <span className="truncate">{headerContextLabel}</span>
          </div>

          <div className="font-mono-ui shrink-0 text-[10px] tracking-[0.2em] text-[var(--mood-muted)]">
            {sourceBadge}
            {shared.floating.clickThrough && shared.windows.floatingOpen ? (
              <span className="ml-4 text-[var(--mood-accent)]">
                OVERLAY LOCKED ({unlockShortcut})
              </span>
            ) : null}
          </div>
        </div>

        {isLrcActive ? (
          <section className="flex max-w-[92vw] flex-col items-start justify-center py-4" aria-live="polite">
            {frame.previousLine ? (
              <p
                className="mb-3 max-w-[44ch] text-[clamp(1rem,1.8vw,1.45rem)] text-[var(--mood-muted)]/55 transition-opacity duration-500"
                style={{ fontFamily: typeStyle.cssFontFamily }}
              >
                {frame.previousLine.text}
              </p>
            ) : null}

            {frame.activeLine ? (
              <h1
                ref={leadRef}
                key={frame.activeLine.id}
                className={`m-0 text-balance ${leadEffectClass}`}
                style={leadInlineStyle}
              >
                {frame.activeLine.text}
              </h1>
            ) : (
              <div className="flex items-center gap-5 py-4">
                <span className="h-px w-16 bg-[var(--mood-accent)]" aria-hidden="true" />
                <span className="font-mono-ui text-[11px] tracking-[0.26em] text-[var(--mood-muted)]">
                  {frame.isBeforeStart ? 'INTRO' : frame.isInstrumentalBreak ? 'INSTRUMENTAL' : 'FIN'}
                </span>
              </div>
            )}

            <div className="mt-5 h-px w-48 overflow-hidden bg-white/[0.1]" aria-hidden="true">
              <div
                className="h-full bg-[var(--mood-accent)] transition-[width] duration-75"
                style={{ width: `${Math.round(frame.lineProgress * 100)}%` }}
              />
            </div>

            {frame.nextLine ? (
              <p ref={echoRef} className={`mt-5 max-w-[40ch] ${echoEffectClass}`} style={echoInlineStyle}>
                {frame.nextLine.text}
              </p>
            ) : null}
          </section>
        ) : isPlainActive && activeLyrics ? (
          <section
            className="my-4 min-h-0 flex-1 overflow-y-auto pr-4"
            aria-label="Plain text lyrics"
          >
            <div className="flex max-w-[42ch] flex-col gap-4 py-2">
              {activeLyrics.lines.map((line) => (
                <p
                  key={line.id}
                  className="m-0 text-balance"
                  style={{
                    fontFamily: typeStyle.cssFontFamily,
                    fontWeight: typeStyle.fontWeight,
                    fontStyle: typeStyle.fontStyle,
                    fontVariationSettings: typeStyle.fontVariationSettings,
                    letterSpacing: `${typeStyle.letterSpacingEm}em`,
                    lineHeight: Math.max(1.18, typeStyle.lineHeight),
                    fontSize: `calc(clamp(1.6rem, 3.2vw, 2.7rem) * ${Math.min(1.1, typeStyle.scale)})`,
                    color: 'var(--mood-ink)'
                  }}
                >
                  {line.text}
                </p>
              ))}
            </div>
          </section>
        ) : activeTrack ? (
          <section
            key={activeTrack.id}
            className="flex max-w-[92vw] flex-col items-start justify-center py-6"
            aria-live="polite"
          >
            <h1 ref={leadRef} className={`m-0 text-balance ${leadEffectClass}`} style={leadInlineStyle}>
              {activeTrack.title}
            </h1>
            <p ref={echoRef} className={`mt-5 max-w-[40ch] ${echoEffectClass}`} style={echoInlineStyle}>
              {activeTrack.artists.length > 0
                ? activeTrack.artists.join(', ')
                : `${activeTrack.localFormat?.toUpperCase() ?? 'LOCAL'} audio loaded`}
            </p>
            <div className="mt-6 h-px w-48 overflow-hidden bg-white/[0.1]" aria-hidden="true">
              <div
                className="h-full bg-[var(--mood-accent)] transition-[width] duration-100"
                style={{ width: `${Math.round(audioFeatures.energy * 100)}%` }}
              />
            </div>
          </section>
        ) : (
          <section
            key={`${activeMoodId}-${typeStyle.isExperimentalOverride ? 'syne' : 'mood'}`}
            className="flex max-w-[92vw] flex-col items-start justify-center py-6"
            aria-live="polite"
          >
            <h1 ref={leadRef} className={`m-0 text-balance ${leadEffectClass}`} style={leadInlineStyle}>
              {profile.specimen.leadLine}
            </h1>
            <p ref={echoRef} className={`mt-5 max-w-[38ch] ${echoEffectClass}`} style={echoInlineStyle}>
              {profile.specimen.echoLine}
            </p>
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="h-px w-8 bg-[var(--mood-accent)]" aria-hidden="true" />
            <span className="font-mono-ui text-[10px] tracking-[0.18em] text-[var(--mood-muted)]">
              {activeLyrics
                ? `${activeLyrics.format.toUpperCase()} · ${activeLyrics.lines.length} LINES${
                    activeLyrics.attribution ? ` · BY ${activeLyrics.attribution.toUpperCase()}` : ''
                  }`
                : activeTrack
                  ? lyricsLookupStatus.phase === 'searching'
                    ? 'SEARCHING LRCLIB FOR SYNCED LYRICS...'
                    : lyricsLookupStatus.phase === 'instrumental'
                      ? 'INSTRUMENTAL TRACK · LRCLIB'
                      : lyricsLookupStatus.phase === 'not-found'
                        ? 'NO LYRICS ON LRCLIB · IMPORT .LRC IN LYRICS'
                        : lyricsLookupStatus.phase === 'error'
                          ? `LYRICS ERROR · ${lyricsLookupStatus.message?.toUpperCase() ?? 'OFFLINE'}`
                          : 'NO LYRICS ATTACHED · AUTO-FETCH VIA LRCLIB'
                  : typeStyle.isExperimentalOverride
                    ? `EXPERIMENTAL OVERRIDE · SYNE VARIABLE · ${typeStyle.fontWeight}`
                    : `SPECIMEN · ${typeStyle.fontFamilyName.toUpperCase()} · ${typeStyle.fontWeight}`}
            </span>
            {activeTrack && !activeLyrics && lyricsLookupStatus.phase !== 'searching' ? (
              <button
                type="button"
                onClick={() => void fetchLyricsOnlineNow()}
                className="font-mono-ui cursor-pointer text-[10px] tracking-[0.16em] text-[var(--mood-accent)] underline decoration-[var(--mood-accent)]/40 underline-offset-4 hover:opacity-80"
              >
                FETCH
              </button>
            ) : null}
          </div>

          {ipcError ? (
            <span className="font-mono-ui text-[10px] tracking-[0.16em] text-[#e0525e]">
              {ipcError}
            </span>
          ) : (
            <span className="font-mono-ui text-[10px] tracking-[0.18em] text-[var(--mood-muted)]/75">
              {shared.mood.manualOverride === null && shared.mood.autoDetected
                ? `AUTO · ${shared.mood.autoDetected.toUpperCase()} (${Math.round(shared.mood.autoConfidence * 100)}%)`
                : isSystemMediaActive
                  ? `WINDOWS SMTC · ${activeTrack?.album ? activeTrack.album.toUpperCase() : 'LIVE'}`
                  : isSpotifyActive
                    ? `SPOTIFY WEB API · ${activeTrack?.album ? activeTrack.album.toUpperCase() : 'SYNCED'}`
                    : isLocalActive
                      ? `ENERGY ${Math.round(audioFeatures.energy * 100)}% · GSAP + THREE.JS`
                      : `${emphasis.toUpperCase()} · ${shared.persistenceReady ? 'SQLITE READY' : 'NO DB'}`}
            </span>
          )}
        </div>
      </main>

      {/* Hairline unified transport (local audio OR LRC preview clock) */}
      {canTransport ? (
        <section
          aria-label="Playback transport"
          className="relative z-20 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/[0.07] bg-black/20 px-10 py-2.5 md:px-16"
        >
          <button
            type="button"
            onClick={() => void controlPlayback({ action: isPlaying ? 'pause' : 'play' })}
            className="font-mono-ui cursor-pointer border-b border-[var(--mood-accent)] pb-0.5 text-[10px] tracking-[0.2em] text-[var(--mood-ink)]"
          >
            {isPlaying ? 'PAUSE' : 'PLAY'}
          </button>

          <button
            type="button"
            onClick={() => void controlPlayback({ action: 'reset' })}
            className="font-mono-ui cursor-pointer text-[10px] tracking-[0.18em] text-[var(--mood-muted)] hover:text-[var(--mood-ink)]"
          >
            RESET
          </button>

          <span className="font-mono-ui text-[10px] tabular-nums tracking-[0.14em] text-[var(--mood-muted)]">
            {formatTimestampMs(positionMs)}
          </span>

          <input
            type="range"
            aria-label="Seek playback position"
            min={0}
            max={Math.max(1000, totalDurationMs)}
            step={100}
            value={Math.min(positionMs, Math.max(1000, totalDurationMs))}
            onChange={(e) =>
              void controlPlayback({ action: 'seek', positionMs: Number(e.target.value) })
            }
            className="moodly-slider flex-1"
            style={{ width: 'auto', minWidth: '140px' }}
          />

          <span className="font-mono-ui text-[10px] tabular-nums tracking-[0.14em] text-[var(--mood-muted)]">
            {formatTimestampMs(totalDurationMs)}
          </span>

          {isLocalActive || isSpotifyActive ? (
            <label className="font-mono-ui flex shrink-0 items-center gap-2 text-[10px] tracking-[0.14em] text-[var(--mood-muted)]">
              <span>VOL {Math.round(shared.playback.volume * 100)}</span>
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.01}
                value={shared.playback.volume}
                onChange={(e) =>
                  void controlPlayback({ action: 'volume', volume: Number(e.target.value) })
                }
                className="moodly-slider"
                style={{ width: '56px' }}
              />
            </label>
          ) : null}

          {isLrcActive && activeLyrics ? (
            <div className="font-mono-ui flex items-center gap-2 text-[10px] tracking-[0.14em] text-[var(--mood-muted)]">
              <button
                type="button"
                onClick={() => void setLyricsOffset(activeLyrics.trackId, activeLyrics.offsetMs - 250)}
                className="cursor-pointer px-1 hover:text-[var(--mood-ink)]"
                aria-label="Delay lyrics by 250ms"
              >
                −
              </button>
              <span className="tabular-nums">
                {activeLyrics.offsetMs >= 0 ? '+' : ''}
                {activeLyrics.offsetMs}MS
              </span>
              <button
                type="button"
                onClick={() => void setLyricsOffset(activeLyrics.trackId, activeLyrics.offsetMs + 250)}
                className="cursor-pointer px-1 hover:text-[var(--mood-ink)]"
                aria-label="Advance lyrics by 250ms"
              >
                +
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Mutually exclusive editorial trays */}
      {openTray === 'audio' ? (
        <AudioTray
          onClose={() => setOpenTray('none')}
          onOpenLyricsTray={() => setOpenTray('lyrics')}
        />
      ) : null}

      {openTray === 'spotify' ? (
        <SpotifyTray
          onClose={() => setOpenTray('none')}
          onOpenLyricsTray={() => setOpenTray('lyrics')}
        />
      ) : null}

      {openTray === 'lyrics' ? <LyricsTray onClose={() => setOpenTray('none')} /> : null}

      {openTray === 'effects' ? (
        <section
          aria-label="Visual effects and beat controls"
          className="relative z-20 flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-white/[0.08] bg-[var(--mood-surface)]/92 px-10 py-3 md:px-14"
        >
          <div className="flex items-center gap-4" role="group" aria-label="Visual style mode">
            {(['cinema', 'gamer', 'cartoon'] as const).map((effect) => {
              const active = activeEffect === effect
              return (
                <button
                  key={effect}
                  type="button"
                  onClick={() => void updateTypography({ visualEffect: effect })}
                  className={`font-mono-ui shrink-0 cursor-pointer whitespace-nowrap border-b pb-0.5 text-[10px] tracking-[0.18em] transition-colors ${
                    active
                      ? effect === 'gamer'
                        ? 'border-[#00f0ff] text-[#00f0ff]'
                        : effect === 'cartoon'
                          ? 'border-[#ffdd33] text-[#ffdd33]'
                          : 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                      : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
                  }`}
                >
                  {effect.toUpperCase()}
                </button>
              )
            })}
          </div>

          <span className="h-3 w-px bg-white/[0.12]" aria-hidden="true" />

          <button
            type="button"
            onClick={() =>
              void updateTypography({ ambienceEnabled: !shared.typography.ambienceEnabled })
            }
            className={`font-mono-ui shrink-0 cursor-pointer whitespace-nowrap border-b pb-0.5 text-[10px] tracking-[0.15em] transition-colors ${
              shared.typography.ambienceEnabled
                ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
            }`}
          >
            {shared.typography.ambienceEnabled ? 'AMBIENCE ON' : 'AMBIENCE OFF'}
          </button>

          <label className="font-mono-ui flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[10px] tracking-[0.14em] text-[var(--mood-muted)]">
            <span>INTENSITY {Math.round(shared.typography.ambienceIntensity * 100)}%</span>
            <input
              type="range"
              aria-label="Ambience intensity"
              min={0.25}
              max={1}
              step={0.05}
              value={shared.typography.ambienceIntensity}
              onChange={(e) =>
                void updateTypography({ ambienceIntensity: Number(e.target.value) })
              }
              className="moodly-slider"
            />
          </label>

          <button
            type="button"
            onClick={() => void setSystemAudioBeatSync(!shared.systemAudioBeatSync)}
            title="Capture Windows output audio in memory for live music-reactive visuals (Spotify Free / desktop apps)"
            className={`font-mono-ui shrink-0 cursor-pointer whitespace-nowrap border-b pb-0.5 text-[10px] tracking-[0.15em] transition-colors ${
              shared.systemAudioBeatSync
                ? 'border-[var(--mood-accent)] text-[var(--mood-accent)]'
                : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
            }`}
          >
            {shared.systemAudioBeatSync ? 'REACTIVE ON' : 'REACTIVE'}
          </button>

          <span className="font-mono-ui ml-auto shrink-0 whitespace-nowrap text-[10px] tracking-[0.16em] text-[var(--mood-muted)]/85">
            {EFFECT_DESCRIPTIONS[activeEffect]}
          </span>
        </section>
      ) : null}

      {openTray === 'typography' ? (
        <section
          aria-label="Typography and overlay controls"
          className="relative z-20 flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-white/[0.08] bg-[var(--mood-surface)]/92 px-10 py-3 md:px-14"
        >
          <label className="font-mono-ui flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[10px] tracking-[0.14em] text-[var(--mood-muted)]">
            <span>SCALE {shared.typography.scale.toFixed(2)}</span>
            <input
              type="range"
              min={0.75}
              max={1.35}
              step={0.01}
              value={shared.typography.scale}
              onChange={(e) => void updateTypography({ scale: Number(e.target.value) })}
              className="moodly-slider"
            />
          </label>

          <label className="font-mono-ui flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[10px] tracking-[0.14em] text-[var(--mood-muted)]">
            <span>
              TRACK {shared.typography.trackingOffsetEm >= 0 ? '+' : ''}
              {shared.typography.trackingOffsetEm.toFixed(3)}
            </span>
            <input
              type="range"
              min={-0.06}
              max={0.18}
              step={0.005}
              value={shared.typography.trackingOffsetEm}
              onChange={(e) => void updateTypography({ trackingOffsetEm: Number(e.target.value) })}
              className="moodly-slider"
            />
          </label>

          {typeStyle.supportsVariableWeight ? (
            <label className="font-mono-ui flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[10px] tracking-[0.14em] text-[var(--mood-muted)]">
              <span>WGHT {typeStyle.fontWeight}</span>
              <input
                type="range"
                min={minW}
                max={maxW}
                step={10}
                value={typeStyle.fontWeight}
                onChange={(e) => void updateTypography({ weight: Number(e.target.value) })}
                className="moodly-slider"
              />
            </label>
          ) : (
            <span className="font-mono-ui shrink-0 whitespace-nowrap text-[10px] tracking-[0.14em] text-[var(--mood-muted)]/55">
              WGHT {typeStyle.fontWeight}
            </span>
          )}

          {typeStyle.supportsItalic ? (
            <button
              type="button"
              onClick={() => void updateTypography({ italic: !shared.typography.italic })}
              className={`font-mono-ui shrink-0 cursor-pointer whitespace-nowrap border-b pb-0.5 text-[10px] tracking-[0.15em] transition-colors ${
                shared.typography.italic
                  ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                  : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
              }`}
            >
              ITALIC
            </button>
          ) : null}

          <button
            type="button"
            onClick={() =>
              void updateTypography({ useExperimentalFace: !shared.typography.useExperimentalFace })
            }
            className={`font-mono-ui shrink-0 cursor-pointer whitespace-nowrap border-b pb-0.5 text-[10px] tracking-[0.15em] transition-colors ${
              shared.typography.useExperimentalFace
                ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
            }`}
          >
            SYNE
          </button>

          <label className="font-mono-ui flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[10px] tracking-[0.14em] text-[var(--mood-muted)]">
            <span>FLOAT {Math.round(shared.floating.opacity * 100)}%</span>
            <input
              type="range"
              min={0.25}
              max={1}
              step={0.01}
              value={shared.floating.opacity}
              onChange={(e) => void updateFloatingConfig({ opacity: Number(e.target.value) })}
              className="moodly-slider"
            />
          </label>

          <button
            type="button"
            onClick={() =>
              void updateFloatingConfig({ clickThrough: !shared.floating.clickThrough })
            }
            className={`font-mono-ui shrink-0 cursor-pointer whitespace-nowrap border-b pb-0.5 text-[10px] tracking-[0.15em] transition-colors ${
              shared.floating.clickThrough
                ? 'border-[var(--mood-accent)] text-[var(--mood-accent)]'
                : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
            }`}
          >
            {shared.floating.clickThrough ? 'LOCKED' : 'LOCK OVERLAY'}
          </button>

          <button
            type="button"
            onClick={() => void resetTypography()}
            className="font-mono-ui ml-auto shrink-0 cursor-pointer whitespace-nowrap text-[10px] tracking-[0.15em] text-[var(--mood-muted)] transition-colors hover:text-[var(--mood-ink)]"
          >
            RESET
          </button>
        </section>
      ) : null}

      {/* Minimal bottom editorial mood index rail */}
      <footer className="relative z-20 flex h-14 shrink-0 items-center justify-between border-t border-white/[0.08] bg-[var(--mood-bg)]/88 px-10 md:px-16">
        <nav className="flex items-center gap-5 overflow-x-auto" aria-label="Mood selector">
          <button
            type="button"
            onClick={() => void setManualMood(null)}
            className={`font-mono-ui shrink-0 cursor-pointer border-b pb-1 pt-1 text-[10px] tracking-[0.18em] transition-colors duration-200 ${
              shared.mood.manualOverride === null
                ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
            }`}
          >
            AUTO
          </button>
          {MOOD_LIST.map((mood) => {
            const active = mood.id === activeMoodId
            return (
              <button
                key={mood.id}
                type="button"
                onClick={() => void setManualMood(mood.id)}
                className={`font-mono-ui flex shrink-0 cursor-pointer items-center gap-2 border-b pb-1 pt-1 text-[11px] tracking-[0.16em] transition-colors duration-200 ${
                  active
                    ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                    : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
                }`}
              >
                <span className={active ? 'text-[var(--mood-accent)]' : 'opacity-50'}>
                  {mood.index}
                </span>
                <span>{mood.label.toUpperCase()}</span>
              </button>
            )
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-5 pl-6">
          <button
            type="button"
            onClick={() => setOpenTray((prev) => (prev === 'audio' ? 'none' : 'audio'))}
            className={`font-mono-ui cursor-pointer border-b pb-1 text-[10px] tracking-[0.2em] transition-colors ${
              openTray === 'audio'
                ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
            }`}
          >
            AUDIO
          </button>
          <button
            type="button"
            onClick={() => setOpenTray((prev) => (prev === 'spotify' ? 'none' : 'spotify'))}
            className={`font-mono-ui cursor-pointer border-b pb-1 text-[10px] tracking-[0.2em] transition-colors ${
              openTray === 'spotify'
                ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
            }`}
          >
            SPOTIFY
          </button>
          <button
            type="button"
            onClick={() => setOpenTray((prev) => (prev === 'lyrics' ? 'none' : 'lyrics'))}
            className={`font-mono-ui cursor-pointer border-b pb-1 text-[10px] tracking-[0.2em] transition-colors ${
              openTray === 'lyrics'
                ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
            }`}
          >
            LYRICS
          </button>
          <button
            type="button"
            onClick={() => setOpenTray((prev) => (prev === 'effects' ? 'none' : 'effects'))}
            className={`font-mono-ui cursor-pointer border-b pb-1 text-[10px] tracking-[0.2em] transition-colors ${
              openTray === 'effects'
                ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                : activeEffect === 'gamer'
                  ? 'border-[#00f0ff]/70 text-[#00f0ff]'
                  : activeEffect === 'cartoon'
                    ? 'border-[#ffdd33]/70 text-[#ffdd33]'
                    : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
            }`}
          >
            EFFECTS
          </button>
          <button
            type="button"
            onClick={() => setOpenTray((prev) => (prev === 'typography' ? 'none' : 'typography'))}
            className={`font-mono-ui cursor-pointer border-b pb-1 text-[10px] tracking-[0.2em] transition-colors ${
              openTray === 'typography'
                ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
            }`}
          >
            {openTray === 'typography' ? 'HIDE TYPE' : 'TYPE'}
          </button>
        </div>
      </footer>
    </div>
  )
}
