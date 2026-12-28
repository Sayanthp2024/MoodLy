import { useEffect, useState } from 'react'
import { useMoodlyStore } from '../store/useMoodlyStore'

interface SpotifyTrayProps {
  readonly onClose: () => void
  readonly onOpenLyricsTray: () => void
}

/**
 * Editorial tray uniting:
 * - Zero-setup Windows Media Session (SMTC) for instant Spotify Free & desktop player sync.
 * - Optional Spotify Web API OAuth PKCE setup (encrypted via Windows DPAPI).
 * Never exposes OAuth tokens to the renderer and never scrapes Spotify's internal lyrics.
 */
export function SpotifyTray({ onClose, onOpenLyricsTray }: SpotifyTrayProps) {
  const spotifyStatus = useMoodlyStore((s) => s.spotifyStatus)
  const smtcStatus = useMoodlyStore((s) => s.systemMediaStatus)
  const playback = useMoodlyStore((s) => s.shared.playback)
  const activeLyrics = useMoodlyStore((s) => s.shared.lyrics)
  const persistenceReady = useMoodlyStore((s) => s.shared.persistenceReady)
  const configureSpotify = useMoodlyStore((s) => s.configureSpotify)
  const connectSpotify = useMoodlyStore((s) => s.connectSpotify)
  const cancelSpotifyConnect = useMoodlyStore((s) => s.cancelSpotifyConnect)
  const disconnectSpotify = useMoodlyStore((s) => s.disconnectSpotify)
  const pollSpotifyNow = useMoodlyStore((s) => s.pollSpotifyNow)
  const refreshSpotifyStatus = useMoodlyStore((s) => s.refreshSpotifyStatus)
  const setSystemMediaEnabled = useMoodlyStore((s) => s.setSystemMediaEnabled)
  const pollSystemMediaNow = useMoodlyStore((s) => s.pollSystemMediaNow)
  const refreshSystemMediaStatus = useMoodlyStore((s) => s.refreshSystemMediaStatus)

  const [clientId, setClientId] = useState(spotifyStatus.clientId)
  const [portText, setPortText] = useState(String(spotifyStatus.redirectPort))
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    void refreshSystemMediaStatus()
    if (persistenceReady) {
      void refreshSpotifyStatus()
    }
  }, [persistenceReady, refreshSpotifyStatus, refreshSystemMediaStatus])

  useEffect(() => {
    setClientId(spotifyStatus.clientId)
    setPortText(String(spotifyStatus.redirectPort))
  }, [spotifyStatus.clientId, spotifyStatus.redirectPort])

  const liveTrack =
    playback.source === 'spotify' || playback.source === 'system-media' ? playback.track : null

  const handleSaveAndConnect = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    const port = Number.parseInt(portText, 10)
    const ok = await configureSpotify({
      clientId: clientId.trim(),
      ...(Number.isInteger(port) && port >= 1024 && port <= 65535 ? { redirectPort: port } : {})
    })
    if (ok && clientId.trim().length > 0) {
      await connectSpotify()
    }
  }

  const handleCopyRedirect = (): void => {
    void navigator.clipboard?.writeText(spotifyStatus.redirectUri).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    })
  }

  return (
    <section
      aria-label="Spotify and Windows Media Session integration"
      className="relative z-20 grid max-h-[280px] grid-cols-1 gap-8 overflow-y-auto border-t border-white/[0.09] bg-[var(--mood-surface)]/95 px-10 py-5 md:grid-cols-[1.05fr_1.15fr] md:px-16"
    >
      {/* Zero-setup Windows Media Session (works out-of-the-box with Spotify Free!) */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="font-mono-ui flex items-center gap-3 text-[10px] tracking-[0.2em]">
            <span className="text-[var(--mood-ink)]">WINDOWS LIVE (SMTC)</span>
            <span
              className={
                smtcStatus.active ? 'text-[var(--mood-accent)]' : 'text-[var(--mood-muted)]'
              }
            >
              {smtcStatus.active
                ? (smtcStatus.sourceLabel ?? 'ACTIVE').toUpperCase()
                : smtcStatus.enabled
                  ? 'LISTENING'
                  : 'OFF'}
            </span>
          </div>

          <div className="flex items-center gap-4">
            {smtcStatus.supported && smtcStatus.enabled ? (
              <button
                type="button"
                onClick={() => void pollSystemMediaNow()}
                className="font-mono-ui cursor-pointer text-[10px] tracking-[0.18em] text-[var(--mood-muted)] hover:text-[var(--mood-ink)]"
              >
                SYNC
              </button>
            ) : null}
            {smtcStatus.supported ? (
              <button
                type="button"
                onClick={() => void setSystemMediaEnabled(!smtcStatus.enabled)}
                className="font-mono-ui cursor-pointer border-b border-[var(--mood-accent)] pb-0.5 text-[10px] tracking-[0.18em] text-[var(--mood-ink)]"
              >
                {smtcStatus.enabled ? 'DISABLE' : 'ENABLE'}
              </button>
            ) : null}
          </div>
        </div>

        {liveTrack ? (
          <div className="flex items-center gap-4 border-t border-white/[0.07] pt-3">
            {liveTrack.artworkUrl ? (
              <img
                src={liveTrack.artworkUrl}
                alt={liveTrack.album ?? liveTrack.title}
                className="h-14 w-14 shrink-0 border border-white/[0.12] object-cover"
              />
            ) : null}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="font-mono-ui truncate text-[11px] tracking-[0.08em] text-[var(--mood-ink)]">
                {liveTrack.title}
              </span>
              <span className="font-mono-ui truncate text-[9px] tracking-[0.14em] text-[var(--mood-muted)]">
                {liveTrack.artists.join(', ')}
                {liveTrack.album ? ` · ${liveTrack.album}` : ''}
              </span>
              <span className="font-mono-ui truncate text-[9px] tracking-[0.14em] text-[var(--mood-accent)]">
                {playback.source === 'system-media'
                  ? `ZERO-SETUP · ${(smtcStatus.sourceLabel ?? 'WINDOWS MEDIA').toUpperCase()}`
                  : `WEB API · ${(spotifyStatus.deviceName ?? 'ACTIVE DEVICE').toUpperCase()}`}
                {activeLyrics?.trackId === liveTrack.id ? ' · LYRICS LINKED' : ''}
              </span>
            </div>
          </div>
        ) : (
          <p className="font-mono-ui border-t border-white/[0.07] pt-3 text-[10px] leading-relaxed tracking-[0.13em] text-[var(--mood-muted)]/75">
            Play any track in Spotify Free, Apple Music, or your browser — Windows SMTC syncs
            title, artwork, position, and play/pause automatically with zero login.
          </p>
        )}

        {smtcStatus.lastError ? (
          <p className="font-mono-ui m-0 text-[10px] tracking-[0.12em] text-[#e0525e]">
            {smtcStatus.lastError}
          </p>
        ) : null}

        <div className="font-mono-ui flex items-center justify-between gap-2 pt-1 text-[9px] tracking-[0.12em] text-[var(--mood-muted)]/65">
          <span>NO INTERNAL LYRICS SCRAPING</span>
          {liveTrack && activeLyrics?.trackId !== liveTrack.id ? (
            <button
              type="button"
              onClick={onOpenLyricsTray}
              className="cursor-pointer underline decoration-white/25 underline-offset-4 hover:text-[var(--mood-ink)]"
            >
              ATTACH .LRC
            </button>
          ) : null}
        </div>
      </div>

      {/* Optional Spotify Web API OAuth PKCE setup */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="font-mono-ui flex items-center gap-3 text-[10px] tracking-[0.2em]">
            <span className="text-[var(--mood-muted)]">SPOTIFY WEB API (PKCE)</span>
            <span
              className={
                spotifyStatus.phase === 'connected'
                  ? 'text-[var(--mood-accent)]'
                  : 'text-[var(--mood-muted)]/70'
              }
            >
              {spotifyStatus.phase.toUpperCase()}
            </span>
          </div>

          <div className="flex items-center gap-4">
            {spotifyStatus.phase === 'awaiting-auth' ? (
              <button
                type="button"
                onClick={() => void cancelSpotifyConnect()}
                className="font-mono-ui cursor-pointer text-[10px] tracking-[0.18em] text-[var(--mood-muted)] hover:text-[var(--mood-ink)]"
              >
                CANCEL
              </button>
            ) : null}
            {spotifyStatus.phase === 'connected' ? (
              <>
                <button
                  type="button"
                  onClick={() => void pollSpotifyNow()}
                  className="font-mono-ui cursor-pointer border-b border-[var(--mood-accent)] pb-0.5 text-[10px] tracking-[0.18em] text-[var(--mood-ink)]"
                >
                  SYNC
                </button>
                <button
                  type="button"
                  onClick={() => void disconnectSpotify()}
                  className="font-mono-ui cursor-pointer text-[10px] tracking-[0.18em] text-[var(--mood-muted)] hover:text-[var(--mood-accent)]"
                >
                  DISCONNECT
                </button>
              </>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="font-mono-ui cursor-pointer text-[10px] tracking-[0.18em] text-[var(--mood-muted)] hover:text-[var(--mood-ink)]"
            >
              CLOSE
            </button>
          </div>
        </div>

        <form onSubmit={(e) => void handleSaveAndConnect(e)} className="flex flex-col gap-3">
          <div className="grid grid-cols-[1fr_84px] gap-4">
            <input
              type="text"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="Optional Spotify App Client ID"
              className="font-mono-ui border-b border-white/[0.14] bg-transparent py-1 text-[11px] text-[var(--mood-ink)] placeholder:text-[var(--mood-muted)]/60 focus:border-[var(--mood-accent)] focus:outline-none"
            />
            <input
              type="text"
              inputMode="numeric"
              value={portText}
              onChange={(e) => setPortText(e.target.value.replace(/\D/g, '').slice(0, 5))}
              placeholder="Port"
              aria-label="Loopback callback port"
              className="font-mono-ui border-b border-white/[0.14] bg-transparent py-1 text-[11px] tabular-nums text-[var(--mood-ink)] placeholder:text-[var(--mood-muted)]/60 focus:border-[var(--mood-accent)] focus:outline-none"
            />
          </div>

          <div className="font-mono-ui flex flex-wrap items-center justify-between gap-2 text-[9px] tracking-[0.14em] text-[var(--mood-muted)]">
            <span className="truncate">{spotifyStatus.redirectUri}</span>
            <button
              type="button"
              onClick={handleCopyRedirect}
              className="cursor-pointer underline decoration-white/25 underline-offset-4 hover:text-[var(--mood-ink)]"
            >
              {copied ? 'COPIED' : 'COPY URI'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="font-mono-ui text-[9px] tracking-[0.14em] text-[var(--mood-muted)]/70">
              {spotifyStatus.encryptionAvailable
                ? 'WINDOWS DPAPI VAULT'
                : 'DPAPI UNAVAILABLE'}
            </span>
            {spotifyStatus.phase !== 'connected' ? (
              <button
                type="submit"
                disabled={
                  !persistenceReady ||
                  !spotifyStatus.encryptionAvailable ||
                  spotifyStatus.phase === 'awaiting-auth' ||
                  clientId.trim().length === 0
                }
                className="font-mono-ui cursor-pointer border-b border-[var(--mood-accent)] pb-0.5 text-[10px] tracking-[0.2em] text-[var(--mood-ink)] transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {spotifyStatus.phase === 'awaiting-auth' ? 'AWAITING BROWSER...' : 'CONNECT API'}
              </button>
            ) : null}
          </div>
        </form>

        {spotifyStatus.lastError ? (
          <p className="font-mono-ui m-0 text-[10px] tracking-[0.12em] text-[#e0525e]">
            {spotifyStatus.lastError}
          </p>
        ) : null}
      </div>
    </section>
  )
}
