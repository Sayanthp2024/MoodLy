import type { PlaybackControlPayload, SystemMediaStatusSnapshot } from '@shared/index'

/**
 * Platform-agnostic contract implemented by Windows SMTC and Linux MPRIS D-Bus adapters.
 */
export interface SystemMediaSessionAdapter {
  startIfEnabled(): void
  getStatus(): SystemMediaStatusSnapshot
  setEnabled(enabled: boolean): SystemMediaStatusSnapshot
  pausePolling(): void
  resumeIfEnabled(): void
  pollNow(): Promise<void>
  controlPlayback(payload: PlaybackControlPayload): Promise<void>
  dispose(): void
}
