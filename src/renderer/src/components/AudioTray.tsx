import { useEffect, useState } from 'react'
import { formatTimestampMs } from '@shared/index'
import { useMoodlyStore } from '../store/useMoodlyStore'

interface AudioTrayProps {
  readonly onClose: () => void
  readonly onOpenLyricsTray: () => void
}

/**
 * Flat, matte editorial tray anchored above the bottom mood rail for local audio
 * selection (MP3, FLAC, WAV, M4A, OGG), Web Audio API analysis readout, and recent SQLite library.
 */
export function AudioTray({ onClose, onOpenLyricsTray }: AudioTrayProps) {
  const [opening, setOpening] = useState(false)

  const recentTracks = useMoodlyStore((s) => s.recentTracks)
  const playback = useMoodlyStore((s) => s.shared.playback)
  const persistenceReady = useMoodlyStore((s) => s.shared.persistenceReady)
  const audioFeatures = useMoodlyStore((s) => s.audioFeatures)
  const lastAutoLoadedLrc = useMoodlyStore((s) => s.lastAutoLoadedLrc)
  const activeLyrics = useMoodlyStore((s) => s.shared.lyrics)
  const openLocalAudioFile = useMoodlyStore((s) => s.openLocalAudioFile)
  const loadLocalTrack = useMoodlyStore((s) => s.loadLocalTrack)
  const removeLocalTrack = useMoodlyStore((s) => s.removeLocalTrack)
  const clearLocalTrack = useMoodlyStore((s) => s.clearLocalTrack)
  const refreshRecentTracks = useMoodlyStore((s) => s.refreshRecentTracks)

  useEffect(() => {
    if (persistenceReady) {
      void refreshRecentTracks()
    }
  }, [persistenceReady, refreshRecentTracks])

  const handleOpenFile = async (): Promise<void> => {
    setOpening(true)
    const opened = await openLocalAudioFile()
    setOpening(false)
    if (opened) {
      onClose()
    }
  }

  const activeTrack = playback.source === 'local' ? playback.track : null

  return (
    <section
      aria-label="Local audio library and Web Audio analysis"
      className="relative z-20 grid max-h-[260px] grid-cols-1 gap-8 overflow-y-auto border-t border-white/[0.09] bg-[var(--mood-surface)]/95 px-10 py-5 md:grid-cols-[1.1fr_1.2fr] md:px-16"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono-ui text-[10px] tracking-[0.2em] text-[var(--mood-ink)]">
            LOCAL AUDIO SOURCE
          </span>

          <div className="flex items-center gap-4">
            <button
              type="button"
              disabled={opening || !persistenceReady}
              onClick={() => void handleOpenFile()}
              className="font-mono-ui cursor-pointer border-b border-[var(--mood-accent)] pb-0.5 text-[10px] tracking-[0.18em] text-[var(--mood-ink)] transition-opacity hover:opacity-80 disabled:opacity-40"
            >
              {opening ? 'OPENING...' : 'OPEN AUDIO FILE'}
            </button>
            {activeTrack ? (
              <button
                type="button"
                onClick={() => {
                  void clearLocalTrack()
                  onClose()
                }}
                className="font-mono-ui cursor-pointer text-[10px] tracking-[0.18em] text-[var(--mood-muted)] hover:text-[var(--mood-ink)]"
              >
                EJECT
              </button>
            ) : null}
          </div>
        </div>

        <p className="font-mono-ui text-[10px] leading-relaxed tracking-[0.14em] text-[var(--mood-muted)]/85">
          MP3 · FLAC · WAV · M4A · OGG — streamed securely via allowlisted{' '}
          <span className="text-[var(--mood-ink)]/80">moodly-media://</span> with automatic sibling{' '}
          <span className="text-[var(--mood-ink)]/80">.lrc</span> discovery.
        </p>

        {activeTrack ? (
          <div className="flex flex-col gap-2 border-t border-white/[0.07] pt-3">
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-mono-ui truncate text-[11px] tracking-[0.1em] text-[var(--mood-ink)]">
                {activeTrack.title}
              </span>
              <span className="font-mono-ui shrink-0 text-[9px] tracking-[0.18em] text-[var(--mood-accent)]">
                {activeTrack.localFormat?.toUpperCase() ?? 'LOCAL'}
                {activeTrack.durationMs > 0 ? ` · ${formatTimestampMs(activeTrack.durationMs)}` : ''}
              </span>
            </div>

            <div className="font-mono-ui flex flex-wrap items-center gap-x-5 gap-y-1 text-[9px] tracking-[0.16em] text-[var(--mood-muted)]">
              <span>ENERGY {Math.round(audioFeatures.energy * 100)}%</span>
              <span>BRIGHT {Math.round(audioFeatures.brightness * 100)}%</span>
              <span>BPM {audioFeatures.bpm !== null ? audioFeatures.bpm : '—'}</span>
              {activeLyrics?.trackId === activeTrack.id ? (
                <span className="text-[var(--mood-accent)]">
                  {lastAutoLoadedLrc ? 'SIBLING .LRC LOADED' : 'LYRICS LINKED'}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onOpenLyricsTray}
                  className="cursor-pointer underline decoration-white/25 underline-offset-4 hover:text-[var(--mood-ink)]"
                >
                  ATTACH .LRC
                </button>
              )}
            </div>

            <div className="h-px w-full bg-white/[0.08]" aria-hidden="true">
              <div
                className="h-full bg-[var(--mood-accent)] transition-[width] duration-100"
                style={{ width: `${Math.round(audioFeatures.energy * 100)}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="font-mono-ui border-t border-white/[0.07] pt-3 text-[10px] tracking-[0.14em] text-[var(--mood-muted)]/65">
            No local audio loaded. Spotify OAuth PKCE adapter arrives in Stage 04.
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="font-mono-ui text-[10px] tracking-[0.2em] text-[var(--mood-muted)]">
            RECENT LOCAL TRACKS ({recentTracks.length})
          </span>
          <button
            type="button"
            onClick={onClose}
            className="font-mono-ui cursor-pointer text-[10px] tracking-[0.18em] text-[var(--mood-muted)] hover:text-[var(--mood-ink)]"
          >
            CLOSE
          </button>
        </div>

        {recentTracks.length === 0 ? (
          <p className="font-mono-ui text-[10px] leading-relaxed tracking-[0.14em] text-[var(--mood-muted)]/70">
            No local tracks opened yet. Choose an audio file to stream it and extract live Web Audio features.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-white/[0.06] overflow-y-auto pr-1">
            {recentTracks.map((track) => {
              const isActive = activeTrack?.id === track.id
              return (
                <div key={track.id} className="flex items-center justify-between gap-3 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      void loadLocalTrack(track.id)
                      onClose()
                    }}
                    className="flex min-w-0 flex-1 cursor-pointer flex-col items-start text-left transition-opacity hover:opacity-100"
                  >
                    <span
                      className={`font-mono-ui truncate text-[11px] tracking-[0.08em] ${
                        isActive ? 'text-[var(--mood-accent)]' : 'text-[var(--mood-ink)]'
                      }`}
                    >
                      {track.title}
                    </span>
                    <span className="font-mono-ui mt-0.5 truncate text-[9px] tracking-[0.14em] text-[var(--mood-muted)]">
                      {track.artists.length > 0 ? `${track.artists.join(', ')} · ` : ''}
                      {track.localFormat.toUpperCase()}
                      {track.durationMs > 0 ? ` · ${formatTimestampMs(track.durationMs)}` : ''}
                      {track.hasLyrics ? ' · LRC' : ''}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-label={`Remove ${track.title}`}
                    onClick={() => void removeLocalTrack(track.id)}
                    className="font-mono-ui cursor-pointer px-1 text-[12px] text-[var(--mood-muted)] transition-colors hover:text-[var(--mood-accent)]"
                  >
                    ×
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
