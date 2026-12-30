import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import type {
  PlaybackControlPayload,
  SystemMediaStatusSnapshot,
  UnifiedTrack
} from '@shared/index'
import type { PersistenceContext } from '../persistence'
import type { SharedStateStore } from '../state/shared-state'
import {
  PLAYERCTL_FORMAT_STRING,
  selectPreferredMprisSnapshot,
  sniffImageMimeType
} from './mpris-utils'
import type { SystemMediaSessionAdapter } from './types'

const execFileAsync = promisify(execFile)
const PREF_ENABLED_KEY = 'systemMedia.enabled'
const POLL_INTERVAL_MS = 1500
const COMMAND_TIMEOUT_MS = 3000
const MAX_ARTWORK_BYTES = 1_572_864 // 1.5 MiB cap matching Windows SMTC adapter

/**
 * Zero-setup Linux MPRIS D-Bus media session service backed by `playerctl`.
 * Detects Spotify Linux, VLC, Rhythmbox, mpv, Firefox, and Chromium without
 * OAuth, API keys, or scraping. Uses strict argv execution (`shell: false`).
 */
export class LinuxMprisMediaSessionService implements SystemMediaSessionAdapter {
  private readonly supported = process.platform === 'linux'
  private enabled: boolean
  private active = false
  private sourceApp: string | null = null
  private sourceLabel: string | null = null
  private activePlayerName: string | null = null
  private lastSyncedAtMs: number | null = null
  private lastError: string | null = null

  private pollTimerId: NodeJS.Timeout | null = null
  private pollInFlight = false
  private lastArtworkByTrack = new Map<string, string>()

  constructor(
    private readonly stateStore: SharedStateStore,
    private readonly persistence: PersistenceContext | null,
    private readonly onStatusChanged: (status: SystemMediaStatusSnapshot) => void
  ) {
    const saved = this.persistence?.preferences.getJson<unknown>(PREF_ENABLED_KEY)
    this.enabled = this.supported && (typeof saved === 'boolean' ? saved : true)
  }

  startIfEnabled(): void {
    if (this.enabled && this.supported) {
      this.startPolling()
      void this.pollNow()
    }
  }

  getStatus(): SystemMediaStatusSnapshot {
    return {
      supported: this.supported,
      enabled: this.enabled,
      active: this.active,
      sourceApp: this.sourceApp,
      sourceLabel: this.sourceLabel,
      lastSyncedAtMs: this.lastSyncedAtMs,
      lastError: this.lastError
    }
  }

  setEnabled(enabled: boolean): SystemMediaStatusSnapshot {
    if (!this.supported) {
      this.enabled = false
      this.lastError = 'Linux MPRIS media detection is only available on Linux.'
      return this.emitStatus()
    }

    this.enabled = enabled
    this.persistence?.preferences.setJson(PREF_ENABLED_KEY, enabled)
    this.lastError = null

    if (enabled) {
      this.startPolling()
      void this.pollNow()
    } else {
      this.stopPolling()
      this.clearActiveSession()
    }

    return this.emitStatus()
  }

  pausePolling(): void {
    this.stopPolling()
    this.active = false
    this.emitStatus()
  }

  resumeIfEnabled(): void {
    if (this.supported && this.enabled) {
      this.startPolling()
      void this.pollNow()
    }
  }

  async pollNow(): Promise<void> {
    if (!this.supported || !this.enabled || this.pollInFlight) {
      return
    }

    const currentSource = this.stateStore.getSnapshot().playback.source
    if (currentSource === 'local' || currentSource === 'spotify') {
      return
    }

    this.pollInFlight = true
    try {
      const { stdout } = await execFileAsync(
        'playerctl',
        ['-a', 'metadata', '--format', PLAYERCTL_FORMAT_STRING],
        { timeout: COMMAND_TIMEOUT_MS, maxBuffer: 256 * 1024 }
      )
      this.lastSyncedAtMs = Date.now()

      const parsed = selectPreferredMprisSnapshot(stdout)
      if (!parsed) {
        this.lastError = null
        this.clearActiveSession()
        this.emitStatus()
        return
      }

      this.active = true
      this.sourceApp = parsed.sourceApp
      this.sourceLabel = parsed.sourceLabel
      this.activePlayerName = parsed.sourceApp.replace(/^mpris:/, '')
      this.lastError = null

      let artworkUrl = this.lastArtworkByTrack.get(parsed.track.id) ?? null
      if (!artworkUrl && parsed.artUrl) {
        artworkUrl = await this.fetchArtworkDataUrl(parsed.artUrl)
        if (artworkUrl) {
          if (this.lastArtworkByTrack.size > 20) {
            const oldest = this.lastArtworkByTrack.keys().next().value
            if (oldest) this.lastArtworkByTrack.delete(oldest)
          }
          this.lastArtworkByTrack.set(parsed.track.id, artworkUrl)
        }
      }

      const trackWithArtwork: UnifiedTrack = {
        ...parsed.track,
        artworkUrl
      }

      const prevTrackId =
        this.stateStore.getSnapshot().playback.source === 'system-media'
          ? this.stateStore.getSnapshot().playback.track?.id ?? null
          : null
      const isTrackChange = prevTrackId !== trackWithArtwork.id

      if (isTrackChange && this.persistence) {
        const savedOverride = this.persistence.moodOverrides.getTrackMoodOverride(trackWithArtwork.id)
        if (savedOverride !== null) {
          this.stateStore.setManualMood(savedOverride)
        }
      }

      const cachedLyrics = isTrackChange
        ? this.persistence?.lyricsCache.getDocument(trackWithArtwork.id) ?? null
        : this.stateStore.getSnapshot().lyrics

      this.stateStore.syncSystemMediaPlayback({
        track: trackWithArtwork,
        status: parsed.status,
        positionMs: parsed.positionMs,
        durationMs: parsed.durationMs,
        lyrics: cachedLyrics,
        replaceLyrics: isTrackChange
      })
      this.emitStatus()
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code
      if (code === 'ENOENT') {
        this.lastError =
          'Install "playerctl" to detect Spotify, VLC, and browser media sessions on Linux.'
      } else {
        // playerctl exits 1 when no MPRIS players are currently running — treat cleanly as idle.
        this.lastError = null
      }
      this.clearActiveSession()
      this.emitStatus()
    } finally {
      this.pollInFlight = false
    }
  }

  async controlPlayback(payload: PlaybackControlPayload): Promise<void> {
    if (!this.supported || !this.enabled || !this.activePlayerName) {
      return
    }
    if (payload.action === 'volume') {
      this.stateStore.controlPlayback(payload)
      return
    }

    const args = ['-p', this.activePlayerName]
    if (payload.action === 'play') {
      args.push('play')
    } else if (payload.action === 'pause') {
      args.push('pause')
    } else if (payload.action === 'reset') {
      args.push('position', '0')
    } else {
      const sec = Math.max(0, payload.positionMs / 1000).toFixed(2)
      args.push('position', sec)
    }

    try {
      await execFileAsync('playerctl', args, { timeout: COMMAND_TIMEOUT_MS })
      this.stateStore.controlPlayback(payload)
      setTimeout(() => {
        void this.pollNow()
      }, 220)
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Unable to control Linux media player.'
      this.emitStatus()
    }
  }

  dispose(): void {
    this.stopPolling()
  }

  private async fetchArtworkDataUrl(rawUrl: string): Promise<string | null> {
    try {
      if (rawUrl.startsWith('file://')) {
        const filePath = fileURLToPath(rawUrl)
        const bytes = await readFile(filePath)
        if (bytes.length > MAX_ARTWORK_BYTES) {
          return null
        }
        const mime = sniffImageMimeType(bytes)
        return mime ? `data:${mime};base64,${bytes.toString('base64')}` : null
      }

      if (rawUrl.startsWith('https://') || rawUrl.startsWith('http://')) {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 3500)
        try {
          const response = await fetch(rawUrl, { signal: controller.signal })
          if (!response.ok) {
            return null
          }
          const contentLen = Number(response.headers.get('content-length') ?? '0')
          if (contentLen > MAX_ARTWORK_BYTES) {
            return null
          }
          const bytes = Buffer.from(await response.arrayBuffer())
          if (bytes.length > MAX_ARTWORK_BYTES) {
            return null
          }
          const mime = sniffImageMimeType(bytes)
          return mime ? `data:${mime};base64,${bytes.toString('base64')}` : null
        } finally {
          clearTimeout(timer)
        }
      }
      return null
    } catch {
      return null
    }
  }

  private clearActiveSession(): void {
    this.active = false
    this.sourceApp = null
    this.sourceLabel = null
    this.activePlayerName = null
    if (this.stateStore.getSnapshot().playback.source === 'system-media') {
      this.stateStore.clearSystemMediaPlayback()
    }
  }

  private startPolling(): void {
    if (this.pollTimerId !== null) {
      return
    }
    this.pollTimerId = setInterval(() => {
      void this.pollNow()
    }, POLL_INTERVAL_MS)
  }

  private stopPolling(): void {
    if (this.pollTimerId !== null) {
      clearInterval(this.pollTimerId)
      this.pollTimerId = null
    }
  }

  private emitStatus(): SystemMediaStatusSnapshot {
    const status = this.getStatus()
    this.onStatusChanged(status)
    return status
  }
}
