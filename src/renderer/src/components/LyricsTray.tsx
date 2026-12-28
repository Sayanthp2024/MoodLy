import { useEffect, useState } from 'react'
import { formatTimestampMs } from '@shared/index'
import { useMoodlyStore } from '../store/useMoodlyStore'

interface LyricsTrayProps {
  readonly onClose: () => void
}

/**
 * Flat, matte editorial tray anchored above the bottom mood rail for importing
 * local .lrc/.txt files, pasting synchronized or plain lyrics, and managing the SQLite cache.
 */
export function LyricsTray({ onClose }: LyricsTrayProps) {
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [content, setContent] = useState('')
  const [importing, setImporting] = useState(false)

  const cachedLyrics = useMoodlyStore((s) => s.cachedLyrics)
  const activeLyrics = useMoodlyStore((s) => s.shared.lyrics)
  const activeTrack = useMoodlyStore((s) => s.shared.playback.track)
  const lookupStatus = useMoodlyStore((s) => s.lyricsLookupStatus)
  const persistenceReady = useMoodlyStore((s) => s.shared.persistenceReady)
  const importLyricsFile = useMoodlyStore((s) => s.importLyricsFile)
  const importLyricsText = useMoodlyStore((s) => s.importLyricsText)
  const loadCachedLyrics = useMoodlyStore((s) => s.loadCachedLyrics)
  const deleteCachedLyrics = useMoodlyStore((s) => s.deleteCachedLyrics)
  const clearActiveLyrics = useMoodlyStore((s) => s.clearActiveLyrics)
  const refreshCachedLyrics = useMoodlyStore((s) => s.refreshCachedLyrics)
  const setLyricsAutoFetchEnabled = useMoodlyStore((s) => s.setLyricsAutoFetchEnabled)
  const fetchLyricsOnlineNow = useMoodlyStore((s) => s.fetchLyricsOnlineNow)

  useEffect(() => {
    if (persistenceReady) {
      void refreshCachedLyrics()
    }
  }, [persistenceReady, refreshCachedLyrics])

  const handleImportFile = async (): Promise<void> => {
    setImporting(true)
    const imported = await importLyricsFile()
    setImporting(false)
    if (imported) {
      onClose()
    }
  }

  const handleImportText = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (!content.trim()) {
      return
    }
    setImporting(true)
    const ok = await importLyricsText({
      content,
      title: title.trim() || null,
      artist: artist.trim() || null,
      source: 'imported'
    })
    setImporting(false)
    if (ok) {
      setTitle('')
      setArtist('')
      setContent('')
      onClose()
    }
  }

  return (
    <section
      aria-label="Lyrics import and SQLite cache"
      className="relative z-20 grid max-h-[270px] grid-cols-1 gap-8 overflow-y-auto border-t border-white/[0.09] bg-[var(--mood-surface)]/95 px-10 py-5 md:grid-cols-[1.25fr_1fr] md:px-16"
    >
      <form onSubmit={(e) => void handleImportText(e)} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono-ui text-[10px] tracking-[0.2em] text-[var(--mood-ink)]">
            IMPORT LRC OR PLAIN TEXT
          </span>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => void setLyricsAutoFetchEnabled(!lookupStatus.enabled)}
              className={`font-mono-ui cursor-pointer border-b pb-0.5 text-[10px] tracking-[0.18em] transition-colors ${
                lookupStatus.enabled
                  ? 'border-[var(--mood-accent)] text-[var(--mood-ink)]'
                  : 'border-transparent text-[var(--mood-muted)] hover:text-[var(--mood-ink)]'
              }`}
            >
              {lookupStatus.enabled ? 'AUTO-FETCH ON' : 'AUTO-FETCH OFF'}
            </button>
            {activeTrack ? (
              <button
                type="button"
                disabled={lookupStatus.phase === 'searching'}
                onClick={() => void fetchLyricsOnlineNow()}
                className="font-mono-ui cursor-pointer text-[10px] tracking-[0.18em] text-[var(--mood-muted)] hover:text-[var(--mood-ink)] disabled:opacity-40"
              >
                {lookupStatus.phase === 'searching' ? 'SEARCHING...' : 'FETCH ONLINE'}
              </button>
            ) : null}
            <button
              type="button"
              disabled={importing || !persistenceReady}
              onClick={() => void handleImportFile()}
              className="font-mono-ui cursor-pointer border-b border-[var(--mood-accent)] pb-0.5 text-[10px] tracking-[0.18em] text-[var(--mood-ink)] transition-opacity hover:opacity-80 disabled:opacity-40"
            >
              OPEN .LRC / .TXT
            </button>
            {activeLyrics ? (
              <button
                type="button"
                onClick={() => {
                  void clearActiveLyrics()
                  onClose()
                }}
                className="font-mono-ui cursor-pointer text-[10px] tracking-[0.18em] text-[var(--mood-muted)] hover:text-[var(--mood-ink)]"
              >
                CLEAR STAGE
              </button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (optional — reads [ti:])"
            className="font-mono-ui border-b border-white/[0.14] bg-transparent py-1 text-[11px] text-[var(--mood-ink)] placeholder:text-[var(--mood-muted)]/60 focus:border-[var(--mood-accent)] focus:outline-none"
          />
          <input
            type="text"
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
            placeholder="Artist (optional — reads [ar:])"
            className="font-mono-ui border-b border-white/[0.14] bg-transparent py-1 text-[11px] text-[var(--mood-ink)] placeholder:text-[var(--mood-muted)]/60 focus:border-[var(--mood-accent)] focus:outline-none"
          />
        </div>

        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={4}
          placeholder="[00:00.00] Paste synchronized LRC cues or plain text lyrics..."
          className="font-mono-ui resize-none border border-white/[0.1] bg-black/25 px-3 py-2 text-[11px] leading-relaxed text-[var(--mood-ink)] placeholder:text-[var(--mood-muted)]/55 focus:border-[var(--mood-accent)] focus:outline-none"
        />

        <div className="flex items-center justify-between">
          <span className="font-mono-ui text-[9px] tracking-[0.16em] text-[var(--mood-muted)]/75">
            {lookupStatus.message
              ? lookupStatus.message.toUpperCase()
              : persistenceReady
                ? 'LRCLIB (LRCLIB.NET) · 30D SQLITE CACHE'
                : 'SQLITE UNAVAILABLE'}
          </span>
          <button
            type="submit"
            disabled={importing || !content.trim() || !persistenceReady}
            className="font-mono-ui cursor-pointer border-b border-[var(--mood-accent)] pb-0.5 text-[10px] tracking-[0.2em] text-[var(--mood-ink)] transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {importing ? 'IMPORTING...' : 'CACHE & LOAD'}
          </button>
        </div>
      </form>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="font-mono-ui text-[10px] tracking-[0.2em] text-[var(--mood-muted)]">
            LOCAL CACHE ({cachedLyrics.length})
          </span>
          <button
            type="button"
            onClick={onClose}
            className="font-mono-ui cursor-pointer text-[10px] tracking-[0.18em] text-[var(--mood-muted)] hover:text-[var(--mood-ink)]"
          >
            CLOSE
          </button>
        </div>

        {cachedLyrics.length === 0 ? (
          <p className="font-mono-ui text-[10px] leading-relaxed tracking-[0.14em] text-[var(--mood-muted)]/70">
            No cached lyrics yet. Open an .lrc or .txt file or paste lyrics on the left.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-white/[0.06] overflow-y-auto pr-1">
            {cachedLyrics.map((entry) => {
              const isActive = activeLyrics?.trackId === entry.trackId
              return (
                <div key={entry.trackId} className="flex items-center justify-between gap-3 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      void loadCachedLyrics(entry.trackId)
                      onClose()
                    }}
                    className="flex min-w-0 flex-1 cursor-pointer flex-col items-start text-left transition-opacity hover:opacity-100"
                  >
                    <span
                      className={`font-mono-ui truncate text-[11px] tracking-[0.08em] ${
                        isActive ? 'text-[var(--mood-accent)]' : 'text-[var(--mood-ink)]'
                      }`}
                    >
                      {entry.title ?? 'Untitled Lyrics'}
                    </span>
                    <span className="font-mono-ui mt-0.5 truncate text-[9px] tracking-[0.14em] text-[var(--mood-muted)]">
                      {entry.artist ? `${entry.artist} · ` : ''}
                      {entry.format.toUpperCase()} · {entry.lineCount} LINES
                      {entry.durationMs ? ` · ${formatTimestampMs(entry.durationMs)}` : ''}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-label={`Delete ${entry.title ?? 'cached lyrics'}`}
                    onClick={() => void deleteCachedLyrics(entry.trackId)}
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
