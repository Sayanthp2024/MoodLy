export interface SystemMediaStatusSnapshot {
  readonly supported: boolean
  readonly enabled: boolean
  readonly active: boolean
  readonly sourceApp: string | null
  readonly sourceLabel: string | null
  readonly lastSyncedAtMs: number | null
  readonly lastError: string | null
}
