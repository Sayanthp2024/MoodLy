import { safeStorage } from 'electron'
import { DEFAULT_SPOTIFY_REDIRECT_PORT } from '@shared/index'
import type { PreferencesRepository } from '../persistence/repositories'

export interface StoredSpotifyTokens {
  readonly accessToken: string
  readonly refreshToken: string
  readonly expiresAtMs: number
  readonly scope: string
}

export interface StoredSpotifyConfig {
  readonly clientId: string
  readonly redirectPort: number
}

const KEYS = Object.freeze({
  CLIENT_ID: 'spotify.clientId',
  REDIRECT_PORT: 'spotify.redirectPort',
  ENCRYPTED_TOKENS: 'spotify.tokens.encrypted'
})

/**
 * Encrypted OAuth token vault backed by Electron `safeStorage` (Windows DPAPI).
 * Never persists plaintext access/refresh tokens and never exposes tokens to the renderer.
 */
export class SpotifyTokenVault {
  constructor(private readonly preferences: PreferencesRepository) {}

  isEncryptionAvailable(): boolean {
    try {
      return safeStorage.isEncryptionAvailable()
    } catch {
      return false
    }
  }

  loadConfig(): StoredSpotifyConfig {
    const rawClientId = this.preferences.getJson<unknown>(KEYS.CLIENT_ID)
    const clientId = typeof rawClientId === 'string' ? rawClientId.trim() : ''

    const rawPort = this.preferences.getJson<unknown>(KEYS.REDIRECT_PORT)
    const redirectPort =
      typeof rawPort === 'number' && Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535
        ? rawPort
        : DEFAULT_SPOTIFY_REDIRECT_PORT

    return { clientId, redirectPort }
  }

  saveConfig(config: StoredSpotifyConfig): void {
    this.preferences.setJson(KEYS.CLIENT_ID, config.clientId.trim())
    this.preferences.setJson(KEYS.REDIRECT_PORT, config.redirectPort)
  }

  saveTokens(tokens: StoredSpotifyTokens): void {
    if (!this.isEncryptionAvailable()) {
      throw new Error('OS credential encryption (DPAPI) is unavailable; refusing to store plaintext Spotify tokens.')
    }
    const serialized = JSON.stringify(tokens)
    const encrypted = safeStorage.encryptString(serialized).toString('base64')
    this.preferences.setJson(KEYS.ENCRYPTED_TOKENS, encrypted)
  }

  loadTokens(): StoredSpotifyTokens | null {
    if (!this.isEncryptionAvailable()) {
      return null
    }
    const raw = this.preferences.getJson<unknown>(KEYS.ENCRYPTED_TOKENS)
    if (typeof raw !== 'string' || raw.length === 0) {
      return null
    }
    try {
      const decrypted = safeStorage.decryptString(Buffer.from(raw, 'base64'))
      const parsed = JSON.parse(decrypted) as Partial<StoredSpotifyTokens>
      if (
        typeof parsed.accessToken !== 'string' ||
        typeof parsed.refreshToken !== 'string' ||
        typeof parsed.expiresAtMs !== 'number'
      ) {
        return null
      }
      return {
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        expiresAtMs: parsed.expiresAtMs,
        scope: typeof parsed.scope === 'string' ? parsed.scope : ''
      }
    } catch {
      return null
    }
  }

  clearTokens(): void {
    this.preferences.setJson(KEYS.ENCRYPTED_TOKENS, null)
  }
}
