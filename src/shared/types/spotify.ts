export type SpotifyConnectionPhase =
  | 'disconnected'
  | 'awaiting-auth'
  | 'connected'
  | 'error'

export interface SpotifyConfigInput {
  readonly clientId: string
  readonly redirectPort?: number
}

export interface SpotifyStatusSnapshot {
  readonly phase: SpotifyConnectionPhase
  readonly configured: boolean
  readonly clientId: string
  readonly redirectUri: string
  readonly redirectPort: number
  readonly encryptionAvailable: boolean
  readonly accountName: string | null
  readonly deviceName: string | null
  readonly isPolling: boolean
  readonly lastSyncedAtMs: number | null
  readonly lastError: string | null
}
