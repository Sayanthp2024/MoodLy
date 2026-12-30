import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface, type Interface } from 'node:readline'
import type {
  PlaybackControlPayload,
  SystemMediaStatusSnapshot,
  UnifiedTrack
} from '@shared/index'
import type { PersistenceContext } from '../persistence'
import type { SharedStateStore } from '../state/shared-state'
import { parseSmtcResponse, type RawSmtcPollResponse } from './smtc-utils'

const POLL_INTERVAL_MS = 1400
const PREF_ENABLED_KEY = 'systemMedia.enabled'

/**
 * Static, zero-interpolation WinRT SMTC worker script for Windows 10/11.
 * Reads official `GlobalSystemMediaTransportControlsSessionManager` state,
 * thumbnails (<= 1.5 MiB data URI), and dispatches OS play/pause/seek commands.
 * Never inspects private app memory or scrapes Spotify internals.
 */
const PS_SMTC_WORKER_SCRIPT = `
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
})[0]

function AwaitOp($WinRtOp, $ResultType) {
  $task = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtOp))
  $task.Wait(4000) | Out-Null
  return $task.Result
}

[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
$asStreamForRead = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream]))

$manager = AwaitOp ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$lastThumbKey = ''
$lastThumbData = $null

function PickSession {
  $sessions = $manager.GetSessions()
  if ($null -eq $sessions -or $sessions.Count -eq 0) {
    return $null
  }
  foreach ($s in $sessions) {
    $appId = [string]$s.SourceAppUserModelId
    if ($appId -match '(?i)spotify') {
      $pb = $s.GetPlaybackInfo()
      if ([string]$pb.PlaybackStatus -eq 'Playing') {
        return $s
      }
    }
  }
  $cur = $manager.GetCurrentSession()
  if ($null -ne $cur) {
    return $cur
  }
  foreach ($s in $sessions) {
    $pb = $s.GetPlaybackInfo()
    if ([string]$pb.PlaybackStatus -eq 'Playing') {
      return $s
    }
  }
  return $sessions[0]
}

function ReadThumbnailDataUrl($thumbRef, $trackKey) {
  if ($trackKey -eq $script:lastThumbKey) {
    return $script:lastThumbData
  }
  $script:lastThumbKey = $trackKey
  $script:lastThumbData = $null
  if ($null -eq $thumbRef) {
    return $null
  }
  try {
    $stream = AwaitOp ($thumbRef.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    if ($null -eq $stream) { return $null }
    $netStream = $asStreamForRead.Invoke($null, @($stream))
    $ms = New-Object System.IO.MemoryStream
    $netStream.CopyTo($ms)
    $bytes = $ms.ToArray()
    $ms.Dispose()
    $netStream.Dispose()
    if ($bytes.Length -gt 8 -and $bytes.Length -le 1572864) {
      $contentType = 'image/jpeg'
      if ($bytes[0] -eq 137 -and $bytes[1] -eq 80 -and $bytes[2] -eq 78 -and $bytes[3] -eq 71) {
        $contentType = 'image/png'
      } elseif ($bytes[0] -eq 82 -and $bytes[1] -eq 73 -and $bytes[2] -eq 70 -and $bytes[3] -eq 70) {
        $contentType = 'image/webp'
      }
      $script:lastThumbData = 'data:' + $contentType + ';base64,' + [Convert]::ToBase64String($bytes)
    }
  } catch {
    $script:lastThumbData = $null
  }
  return $script:lastThumbData
}

while ($true) {
  $line = [Console]::ReadLine()
  if ($null -eq $line) { break }
  if ($line.Trim() -eq '') { continue }
  try {
    $req = $line | ConvertFrom-Json
    $cmd = [string]$req.cmd
    if ($cmd -eq 'exit') { break }

    $session = PickSession
    if ($cmd -eq 'poll') {
      if ($null -eq $session) {
        [Console]::WriteLine('{"active":false}')
        [Console]::Out.Flush()
        continue
      }
      $props = AwaitOp ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $pb = $session.GetPlaybackInfo()
      $tl = $session.GetTimelineProperties()
      $status = [string]$pb.PlaybackStatus
      $durationMs = [int64][Math]::Max(0, ($tl.EndTime - $tl.StartTime).TotalMilliseconds)
      $posMs = [double]$tl.Position.TotalMilliseconds
      if ($status -eq 'Playing' -and $tl.LastUpdatedTime.Year -gt 2000) {
        $elapsed = ([DateTimeOffset]::UtcNow - $tl.LastUpdatedTime).TotalMilliseconds
        if ($elapsed -gt 0 -and $elapsed -lt 3600000) {
          $posMs = $posMs + $elapsed
        }
      }
      if ($durationMs -gt 0 -and $posMs -gt $durationMs) { $posMs = $durationMs }
      if ($posMs -lt 0) { $posMs = 0 }

      $sourceApp = [string]$session.SourceAppUserModelId
      $title = [string]$props.Title
      $artist = [string]$props.Artist
      $album = [string]$props.AlbumTitle
      $trackKey = ($sourceApp + '|' + $artist + '|' + $title)
      $thumb = ReadThumbnailDataUrl $props.Thumbnail $trackKey

      $payload = @{
        active = $true
        sourceApp = $sourceApp
        title = $title
        artist = $artist
        album = $album
        status = $status
        positionMs = [int64]$posMs
        durationMs = $durationMs
        trackKey = $trackKey
        thumbnailDataUrl = $thumb
      }
      [Console]::WriteLine(($payload | ConvertTo-Json -Compress))
      [Console]::Out.Flush()
      continue
    }

    if ($null -eq $session) {
      [Console]::WriteLine('{"ok":false,"error":"No active Windows media session"}')
      [Console]::Out.Flush()
      continue
    }

    if ($cmd -eq 'play') {
      $res = AwaitOp ($session.TryPlayAsync()) ([bool])
      [Console]::WriteLine((@{ ok = [bool]$res } | ConvertTo-Json -Compress))
      [Console]::Out.Flush()
    } elseif ($cmd -eq 'pause') {
      $res = AwaitOp ($session.TryPauseAsync()) ([bool])
      [Console]::WriteLine((@{ ok = [bool]$res } | ConvertTo-Json -Compress))
      [Console]::Out.Flush()
    } elseif ($cmd -eq 'seek') {
      $posMs = [int64][Math]::Max(0, [double]$req.positionMs)
      $ticks = $posMs * 10000
      $res = AwaitOp ($session.TryChangePlaybackPositionAsync($ticks)) ([bool])
      [Console]::WriteLine((@{ ok = [bool]$res } | ConvertTo-Json -Compress))
      [Console]::Out.Flush()
    } else {
      [Console]::WriteLine('{"ok":false,"error":"Unsupported command"}')
      [Console]::Out.Flush()
    }
  } catch {
    $msg = ($_.Exception.Message -replace '[\\r\\n]+', ' ')
    [Console]::WriteLine((@{ active = $false; ok = $false; error = $msg } | ConvertTo-Json -Compress))
    [Console]::Out.Flush()
  }
}
`

import type { SystemMediaSessionAdapter } from './types'

interface PendingRequest {
  readonly resolve: (line: string) => void
  readonly reject: (err: Error) => void
  readonly timer: NodeJS.Timeout
}

/**
 * Zero-setup Windows Media Session (SMTC) service.
 * Automatically detects live Spotify Free, Apple Music, browser, and desktop player sessions
 * using Windows' official WinRT API without API keys, OAuth, or scraping.
 */
export class WindowsMediaSessionService implements SystemMediaSessionAdapter {
  private readonly supported = process.platform === 'win32'
  private enabled: boolean
  private active = false
  private sourceApp: string | null = null
  private sourceLabel: string | null = null
  private lastSyncedAtMs: number | null = null
  private lastError: string | null = null

  private worker: ChildProcessWithoutNullStreams | null = null
  private readline: Interface | null = null
  private pendingQueue: PendingRequest[] = []
  private pollTimerId: NodeJS.Timeout | null = null
  private pollInFlight = false
  private lastArtworkByTrack = new Map<string, string>()

  constructor(
    private readonly stateStore: SharedStateStore,
    private readonly persistence: PersistenceContext | null,
    private readonly onStatusChanged: (status: SystemMediaStatusSnapshot) => void
  ) {
    const saved = this.persistence?.preferences.getJson<unknown>(PREF_ENABLED_KEY)
    // Enabled by default on Windows so Spotify Free works immediately on launch.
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
      this.lastError = 'Windows Media Session is only available on Windows.'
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
      this.stopWorker()
      this.active = false
      this.sourceApp = null
      this.sourceLabel = null
      if (this.stateStore.getSnapshot().playback.source === 'system-media') {
        this.stateStore.clearSystemMediaPlayback()
      }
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

    // Respect explicit local audio or authenticated Spotify Web API sessions.
    const currentSource = this.stateStore.getSnapshot().playback.source
    if (currentSource === 'local' || currentSource === 'spotify') {
      return
    }

    this.pollInFlight = true
    try {
      const rawLine = await this.sendCommand({ cmd: 'poll' })
      const raw = JSON.parse(rawLine) as RawSmtcPollResponse
      this.lastSyncedAtMs = Date.now()

      if (raw.error) {
        this.lastError = raw.error
        this.active = false
        this.emitStatus()
        return
      }

      const parsed = parseSmtcResponse(raw)
      if (!parsed) {
        this.active = false
        this.sourceApp = null
        this.sourceLabel = null
        this.lastError = null
        if (this.stateStore.getSnapshot().playback.source === 'system-media') {
          this.stateStore.clearSystemMediaPlayback()
        }
        this.emitStatus()
        return
      }

      this.active = true
      this.sourceApp = parsed.sourceApp
      this.sourceLabel = parsed.sourceLabel
      this.lastError = null

      if (parsed.thumbnailDataUrl) {
        if (this.lastArtworkByTrack.size > 20) {
          const oldest = this.lastArtworkByTrack.keys().next().value
          if (oldest) this.lastArtworkByTrack.delete(oldest)
        }
        this.lastArtworkByTrack.set(parsed.track.id, parsed.thumbnailDataUrl)
      }

      const artworkUrl =
        parsed.thumbnailDataUrl ?? this.lastArtworkByTrack.get(parsed.track.id) ?? null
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
      this.lastError = err instanceof Error ? err.message : 'Windows Media Session read failed.'
      this.active = false
      this.emitStatus()
    } finally {
      this.pollInFlight = false
    }
  }

  async controlPlayback(payload: PlaybackControlPayload): Promise<void> {
    if (!this.supported || !this.enabled) {
      return
    }
    if (payload.action === 'volume') {
      this.stateStore.controlPlayback(payload)
      return
    }
    const cmdPayload =
      payload.action === 'play'
        ? { cmd: 'play' }
        : payload.action === 'pause'
          ? { cmd: 'pause' }
          : payload.action === 'reset'
            ? { cmd: 'seek', positionMs: 0 }
            : { cmd: 'seek', positionMs: Math.max(0, Math.round(payload.positionMs)) }

    await this.sendCommand(cmdPayload)
    this.stateStore.controlPlayback(payload)
    setTimeout(() => {
      void this.pollNow()
    }, 220)
  }

  dispose(): void {
    this.stopPolling()
    this.stopWorker()
  }

  private ensureWorker(): ChildProcessWithoutNullStreams {
    if (this.worker && !this.worker.killed) {
      return this.worker
    }

    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS_SMTC_WORKER_SCRIPT],
      {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        shell: false
      }
    )

    const rl = createInterface({ input: child.stdout })
    rl.on('line', (line) => {
      const next = this.pendingQueue.shift()
      if (!next) return
      clearTimeout(next.timer)
      next.resolve(line)
    })

    child.on('exit', () => {
      this.rejectAllPending(new Error('Windows Media Session worker exited.'))
      this.worker = null
      this.readline?.close()
      this.readline = null
    })

    child.on('error', (err) => {
      this.rejectAllPending(err)
      this.worker = null
      this.readline?.close()
      this.readline = null
    })

    this.worker = child
    this.readline = rl
    return child
  }

  private sendCommand(command: Record<string, unknown>): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const worker = this.ensureWorker()
      const timer = setTimeout(() => {
        const idx = this.pendingQueue.findIndex((item) => item.resolve === resolve)
        if (idx >= 0) {
          this.pendingQueue.splice(idx, 1)
        }
        reject(new Error('Windows Media Session command timed out.'))
      }, 6000)

      this.pendingQueue.push({ resolve, reject, timer })
      worker.stdin.write(`${JSON.stringify(command)}\n`, 'utf8')
    })
  }

  private rejectAllPending(err: Error): void {
    while (this.pendingQueue.length > 0) {
      const item = this.pendingQueue.shift()
      if (!item) continue
      clearTimeout(item.timer)
      item.reject(err)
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

  private stopWorker(): void {
    if (this.worker && !this.worker.killed) {
      try {
        this.worker.stdin.write('{"cmd":"exit"}\n', 'utf8')
      } catch {
        // Ignore broken pipe during teardown.
      }
      this.worker.kill()
    }
    this.rejectAllPending(new Error('Windows Media Session stopped.'))
    this.readline?.close()
    this.readline = null
    this.worker = null
  }

  private emitStatus(): SystemMediaStatusSnapshot {
    const snapshot = this.getStatus()
    this.onStatusChanged(snapshot)
    return snapshot
  }
}
