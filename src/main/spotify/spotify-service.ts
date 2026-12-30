import { shell } from 'electron'
import { createServer, type Server } from 'node:http'
import {
  SPOTIFY_REDIRECT_PATH,
  type PlaybackControlPayload,
  type SpotifyConfigInput,
  type SpotifyConnectionPhase,
  type SpotifyStatusSnapshot,
  type UnifiedTrack
} from '@shared/index'
import type { PersistenceContext } from '../persistence'
import type { SpotifyTokenVault, StoredSpotifyTokens } from '../security/token-vault'
import type { SharedStateStore } from '../state/shared-state'
import {
  SPOTIFY_API_BASE,
  SPOTIFY_AUTHORIZE_ENDPOINT,
  SPOTIFY_TOKEN_ENDPOINT,
  buildSpotifyAuthorizeUrl,
  buildSpotifyRedirectUri,
  computeCodeChallenge,
  generateCodeVerifier,
  generateStateToken,
  isAllowedSpotifyArtworkUrl,
  parseSpotifyCurrentlyPlaying,
  verifyOAuthState
} from './pkce'

const POLL_INTERVAL_MS = 2500
const AUTH_TIMEOUT_MS = 180_000
const MAX_ARTWORK_BYTES = 2 * 1024 * 1024

const CALLBACK_SUCCESS_HTML = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>MOODLY — Spotify Connected</title>
<style>
  body { margin:0; height:100vh; display:flex; align-items:center; justify-content:center;
         background:#090708; color:#f4eae6; font-family:'Cascadia Mono',Consolas,monospace; }
  main { text-align:center; padding:32px; border-top:1px solid #c94b5e; }
  h1 { font-size:16px; letter-spacing:0.24em; margin:0 0 12px; font-weight:600; }
  p { font-size:12px; color:#a38b8e; letter-spacing:0.08em; margin:0; }
</style></head>
<body><main><h1>MOODLY CONNECTED</h1><p>Spotify authorization complete. You may close this tab.</p></main></body></html>`

const CALLBACK_ERROR_HTML = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>MOODLY — Authorization Failed</title>
<style>
  body { margin:0; height:100vh; display:flex; align-items:center; justify-content:center;
         background:#090708; color:#f4eae6; font-family:'Cascadia Mono',Consolas,monospace; }
  main { text-align:center; padding:32px; border-top:1px solid #e02430; }
  h1 { font-size:16px; letter-spacing:0.24em; margin:0 0 12px; font-weight:600; }
  p { font-size:12px; color:#a38b8e; letter-spacing:0.08em; margin:0; }
</style></head>
<body><main><h1>AUTHORIZATION FAILED</h1><p>Return to MOODLY to check the error message and retry.</p></main></body></html>`

export class SpotifyService {
  private phase: SpotifyConnectionPhase = 'disconnected'
  private tokens: StoredSpotifyTokens | null = null
  private accountName: string | null = null
  private deviceName: string | null = null
  private lastSyncedAtMs: number | null = null
  private lastError: string | null = null

  private callbackServer: Server | null = null
  private authTimeoutId: NodeJS.Timeout | null = null
  private pollTimerId: NodeJS.Timeout | null = null
  private refreshPromise: Promise<string> | null = null
  private retryAfterUntilMs = 0
  private readonly artworkCache = new Map<string, string>()

  constructor(
    private readonly vault: SpotifyTokenVault,
    private readonly stateStore: SharedStateStore,
    private readonly persistence: PersistenceContext | null,
    private readonly onStatusChanged: (status: SpotifyStatusSnapshot) => void
  ) {
    const existingTokens = this.vault.loadTokens()
    const config = this.vault.loadConfig()
    if (existingTokens && config.clientId) {
      this.tokens = existingTokens
      this.phase = 'connected'
      this.startPolling()
      void this.loadAccountProfile()
    }
  }

  getStatus(): SpotifyStatusSnapshot {
    const config = this.vault.loadConfig()
    return {
      phase: this.phase,
      configured: config.clientId.length > 0,
      clientId: config.clientId,
      redirectUri: buildSpotifyRedirectUri(config.redirectPort),
      redirectPort: config.redirectPort,
      encryptionAvailable: this.vault.isEncryptionAvailable(),
      accountName: this.accountName,
      deviceName: this.deviceName,
      isPolling: this.pollTimerId !== null,
      lastSyncedAtMs: this.lastSyncedAtMs,
      lastError: this.lastError
    }
  }

  configure(input: SpotifyConfigInput): SpotifyStatusSnapshot {
    const current = this.vault.loadConfig()
    const nextPort = input.redirectPort ?? current.redirectPort
    this.vault.saveConfig({ clientId: input.clientId.trim(), redirectPort: nextPort })
    if (!input.clientId.trim()) {
      this.disconnect()
    }
    this.lastError = null
    return this.emitStatus()
  }

  async connect(): Promise<SpotifyStatusSnapshot> {
    const config = this.vault.loadConfig()
    if (!config.clientId) {
      this.phase = 'error'
      this.lastError = 'Enter your Spotify App Client ID first.'
      return this.emitStatus()
    }
    if (!this.vault.isEncryptionAvailable()) {
      this.phase = 'error'
      this.lastError =
        'OS keyring (safeStorage) is unavailable; cannot safely store OAuth tokens. On Linux, install GNOME Keyring (libsecret) or KWallet.'
      return this.emitStatus()
    }

    this.cancelConnect()

    const verifier = generateCodeVerifier()
    const challenge = computeCodeChallenge(verifier)
    const stateToken = generateStateToken()
    const redirectUri = buildSpotifyRedirectUri(config.redirectPort)

    const authUrl = buildSpotifyAuthorizeUrl({
      clientId: config.clientId,
      redirectUri,
      codeChallenge: challenge,
      state: stateToken
    })

    if (!authUrl.startsWith(`${SPOTIFY_AUTHORIZE_ENDPOINT}?`)) {
      throw new Error('Refused to open unexpected OAuth authorization endpoint.')
    }

    await new Promise<void>((resolve, reject) => {
      const server = createServer((req, res) => {
        const reqUrl = new URL(req.url ?? '/', redirectUri)
        if (reqUrl.pathname !== SPOTIFY_REDIRECT_PATH) {
          res.writeHead(404, { 'Content-Type': 'text/plain' })
          res.end('Not found')
          return
        }

        const errorParam = reqUrl.searchParams.get('error')
        const codeParam = reqUrl.searchParams.get('code')
        const receivedState = reqUrl.searchParams.get('state')

        if (errorParam || !codeParam || !verifyOAuthState(stateToken, receivedState)) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(CALLBACK_ERROR_HTML)
          this.phase = 'error'
          this.lastError = errorParam
            ? `Spotify authorization denied: ${errorParam}`
            : 'Invalid OAuth callback state or missing authorization code.'
          this.cancelPendingServer()
          this.emitStatus()
          return
        }

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(CALLBACK_SUCCESS_HTML)
        this.cancelPendingServer()

        void this.exchangeAuthorizationCode({
          clientId: config.clientId,
          code: codeParam,
          redirectUri,
          codeVerifier: verifier
        })
      })

      server.on('error', (err: NodeJS.ErrnoException) => {
        this.cancelPendingServer()
        if (err.code === 'EADDRINUSE') {
          reject(new Error(`Loopback port ${config.redirectPort} is already in use. Choose another port in Spotify settings.`))
        } else {
          reject(err)
        }
      })

      server.listen(config.redirectPort, '127.0.0.1', () => {
        this.callbackServer = server
        this.authTimeoutId = setTimeout(() => {
          this.cancelPendingServer()
          if (this.phase === 'awaiting-auth') {
            this.phase = 'error'
            this.lastError = 'Spotify sign-in timed out. Try connecting again.'
            this.emitStatus()
          }
        }, AUTH_TIMEOUT_MS)
        resolve()
      })
    }).catch((err: unknown) => {
      this.phase = 'error'
      this.lastError = err instanceof Error ? err.message : 'Unable to start loopback OAuth server.'
      this.emitStatus()
    })

    if (!this.callbackServer) {
      return this.getStatus()
    }

    this.phase = 'awaiting-auth'
    this.lastError = null
    this.emitStatus()

    try {
      await shell.openExternal(authUrl)
    } catch (err) {
      this.cancelPendingServer()
      this.phase = 'error'
      this.lastError = err instanceof Error ? err.message : 'Failed to open browser for Spotify login.'
      this.emitStatus()
    }

    return this.getStatus()
  }

  cancelConnect(): SpotifyStatusSnapshot {
    this.cancelPendingServer()
    if (this.phase === 'awaiting-auth') {
      this.phase = this.tokens ? 'connected' : 'disconnected'
      this.lastError = null
      this.emitStatus()
    }
    return this.getStatus()
  }

  disconnect(): SpotifyStatusSnapshot {
    this.cancelPendingServer()
    this.stopPolling()
    this.vault.clearTokens()
    this.tokens = null
    this.accountName = null
    this.deviceName = null
    this.lastError = null
    this.phase = 'disconnected'

    if (this.stateStore.getSnapshot().playback.source === 'spotify') {
      this.stateStore.clearSpotifyPlayback()
    }

    return this.emitStatus()
  }

  pausePolling(): void {
    this.stopPolling()
    this.emitStatus()
  }

  resumePollingIfConnected(): void {
    if (this.tokens && this.phase === 'connected') {
      this.startPolling()
      void this.pollNow()
    }
  }

  async pollNow(): Promise<void> {
    if (!this.tokens) {
      return
    }
    if (Date.now() < this.retryAfterUntilMs) {
      return
    }
    try {
      const response = await this.spotifyFetch('/me/player')
      if (response.status === 204) {
        this.deviceName = null
        this.lastSyncedAtMs = Date.now()
        if (this.stateStore.getSnapshot().playback.source === 'spotify') {
          this.stateStore.clearSpotifyPlayback()
        }
        this.emitStatus()
        return
      }

      if (response.status === 429) {
        const retrySec = Number.parseInt(response.headers.get('retry-after') ?? '5', 10)
        this.retryAfterUntilMs = Date.now() + Math.max(2, retrySec) * 1000
        return
      }

      if (!response.ok) {
        if (response.status === 403) {
          this.lastError = 'Spotify API denied playback read (403). Check app scopes/allowlist.'
          this.emitStatus()
        }
        return
      }

      const payload: unknown = await response.json()
      const parsed = parseSpotifyCurrentlyPlaying(payload)
      this.lastSyncedAtMs = Date.now()
      this.lastError = null

      if (!parsed) {
        this.deviceName = null
        if (this.stateStore.getSnapshot().playback.source === 'spotify') {
          this.stateStore.clearSpotifyPlayback()
        }
        this.emitStatus()
        return
      }

      this.deviceName = parsed.deviceName
      const previousTrackId =
        this.stateStore.getSnapshot().playback.source === 'spotify'
          ? this.stateStore.getSnapshot().playback.track?.id ?? null
          : null

      let artworkDataUrl: string | null =
        previousTrackId === parsed.track.id
          ? this.stateStore.getSnapshot().playback.track?.artworkUrl ?? null
          : null

      if (!artworkDataUrl && parsed.artworkSourceUrl) {
        artworkDataUrl = await this.fetchArtworkDataUrl(parsed.artworkSourceUrl)
      }

      const trackWithArtwork: UnifiedTrack = {
        ...parsed.track,
        artworkUrl: artworkDataUrl
      }

      const isTrackChange = previousTrackId !== trackWithArtwork.id
      const cachedLyrics = isTrackChange
        ? this.persistence?.lyricsCache.getDocument(trackWithArtwork.id) ?? null
        : this.stateStore.getSnapshot().lyrics

      this.stateStore.syncSpotifyPlayback({
        track: trackWithArtwork,
        status: parsed.status,
        positionMs: parsed.positionMs,
        durationMs: parsed.durationMs,
        volume: parsed.volume ?? this.stateStore.getSnapshot().playback.volume,
        lyrics: cachedLyrics,
        replaceLyrics: isTrackChange
      })
      this.emitStatus()
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Spotify sync error.'
      this.emitStatus()
    }
  }

  async controlPlayback(payload: PlaybackControlPayload): Promise<void> {
    if (!this.tokens) {
      throw new Error('Spotify is not connected.')
    }

    let endpoint = ''
    switch (payload.action) {
      case 'play':
        endpoint = '/me/player/play'
        break
      case 'pause':
        endpoint = '/me/player/pause'
        break
      case 'reset':
        endpoint = '/me/player/seek?position_ms=0'
        break
      case 'seek':
        endpoint = `/me/player/seek?position_ms=${Math.max(0, Math.round(payload.positionMs))}`
        break
      case 'volume':
        endpoint = `/me/player/volume?volume_percent=${Math.round(payload.volume * 100)}`
        break
    }

    const res = await this.spotifyFetch(endpoint, { method: 'PUT' })
    if (res.status === 403) {
      throw new Error('Spotify playback control requires Spotify Premium.')
    }
    if (res.status === 404) {
      throw new Error('No active Spotify playback device found.')
    }
    if (!res.ok && res.status !== 204) {
      throw new Error(`Spotify playback command failed (${res.status}).`)
    }

    // Apply optimistic anchor immediately, then refresh exact state shortly after.
    this.stateStore.controlPlayback(payload)
    setTimeout(() => {
      void this.pollNow()
    }, 350)
  }

  dispose(): void {
    this.cancelPendingServer()
    this.stopPolling()
    this.artworkCache.clear()
  }

  private async exchangeAuthorizationCode(params: {
    readonly clientId: string
    readonly code: string
    readonly redirectUri: string
    readonly codeVerifier: string
  }): Promise<void> {
    try {
      const body = new URLSearchParams({
        client_id: params.clientId,
        grant_type: 'authorization_code',
        code: params.code,
        redirect_uri: params.redirectUri,
        code_verifier: params.codeVerifier
      })

      const res = await fetch(SPOTIFY_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString()
      })

      if (!res.ok) {
        const text = await res.text()
        throw new Error(`Token exchange failed (${res.status}): ${text.slice(0, 140)}`)
      }

      const data = (await res.json()) as {
        access_token?: string
        refresh_token?: string
        expires_in?: number
        scope?: string
      }

      if (!data.access_token || !data.refresh_token) {
        throw new Error('Spotify token response omitted access or refresh token.')
      }

      const tokens: StoredSpotifyTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAtMs: Date.now() + (data.expires_in ?? 3600) * 1000,
        scope: data.scope ?? ''
      }

      this.vault.saveTokens(tokens)
      this.tokens = tokens
      this.phase = 'connected'
      this.lastError = null
      this.emitStatus()

      await this.loadAccountProfile()
      this.startPolling()
      await this.pollNow()
    } catch (err) {
      this.phase = 'error'
      this.lastError = err instanceof Error ? err.message : 'Spotify token exchange failed.'
      this.emitStatus()
    }
  }

  private async refreshAccessToken(): Promise<string> {
    if (this.refreshPromise) {
      return this.refreshPromise
    }

    this.refreshPromise = (async () => {
      const config = this.vault.loadConfig()
      if (!config.clientId || !this.tokens?.refreshToken) {
        this.disconnect()
        throw new Error('Spotify session expired. Please reconnect.')
      }

      const body = new URLSearchParams({
        client_id: config.clientId,
        grant_type: 'refresh_token',
        refresh_token: this.tokens.refreshToken
      })

      const res = await fetch(SPOTIFY_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString()
      })

      if (!res.ok) {
        if (res.status === 400 || res.status === 401) {
          this.disconnect()
        }
        throw new Error(`Spotify token refresh failed (${res.status}).`)
      }

      const data = (await res.json()) as {
        access_token?: string
        refresh_token?: string
        expires_in?: number
        scope?: string
      }

      if (!data.access_token) {
        throw new Error('Spotify refresh response omitted access token.')
      }

      const updated: StoredSpotifyTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token ?? this.tokens.refreshToken,
        expiresAtMs: Date.now() + (data.expires_in ?? 3600) * 1000,
        scope: data.scope ?? this.tokens.scope
      }

      this.vault.saveTokens(updated)
      this.tokens = updated
      return updated.accessToken
    })().finally(() => {
      this.refreshPromise = null
    })

    return this.refreshPromise
  }

  private async getValidAccessToken(): Promise<string> {
    if (!this.tokens) {
      throw new Error('Spotify is not connected.')
    }
    if (this.tokens.expiresAtMs - 60_000 <= Date.now()) {
      return this.refreshAccessToken()
    }
    return this.tokens.accessToken
  }

  private async spotifyFetch(path: string, init?: RequestInit, retried = false): Promise<Response> {
    const token = await this.getValidAccessToken()
    const res = await fetch(`${SPOTIFY_API_BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init?.headers ?? {})
      }
    })
    if (res.status === 401 && !retried) {
      await this.refreshAccessToken()
      return this.spotifyFetch(path, init, true)
    }
    return res
  }

  private async loadAccountProfile(): Promise<void> {
    try {
      const res = await this.spotifyFetch('/me')
      if (!res.ok) {
        return
      }
      const data = (await res.json()) as { display_name?: string; id?: string }
      this.accountName = data.display_name || data.id || null
      this.emitStatus()
    } catch {
      // Non-fatal profile lookup.
    }
  }

  private async fetchArtworkDataUrl(sourceUrl: string): Promise<string | null> {
    if (!isAllowedSpotifyArtworkUrl(sourceUrl)) {
      return null
    }
    const cached = this.artworkCache.get(sourceUrl)
    if (cached) {
      return cached
    }
    try {
      const res = await fetch(sourceUrl)
      if (!res.ok) {
        return null
      }
      const contentType = res.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? ''
      if (!contentType.startsWith('image/')) {
        return null
      }
      const buffer = Buffer.from(await res.arrayBuffer())
      if (buffer.byteLength === 0 || buffer.byteLength > MAX_ARTWORK_BYTES) {
        return null
      }
      const dataUrl = `data:${contentType};base64,${buffer.toString('base64')}`
      if (this.artworkCache.size > 24) {
        const oldest = this.artworkCache.keys().next().value
        if (oldest) {
          this.artworkCache.delete(oldest)
        }
      }
      this.artworkCache.set(sourceUrl, dataUrl)
      return dataUrl
    } catch {
      return null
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

  private cancelPendingServer(): void {
    if (this.authTimeoutId !== null) {
      clearTimeout(this.authTimeoutId)
      this.authTimeoutId = null
    }
    if (this.callbackServer) {
      this.callbackServer.close()
      this.callbackServer = null
    }
  }

  private emitStatus(): SpotifyStatusSnapshot {
    const snapshot = this.getStatus()
    this.onStatusChanged(snapshot)
    return snapshot
  }
}
