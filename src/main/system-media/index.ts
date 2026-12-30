import type { SystemMediaStatusSnapshot } from '@shared/index'
import type { PersistenceContext } from '../persistence'
import type { SharedStateStore } from '../state/shared-state'
import { LinuxMprisMediaSessionService } from './mpris-service'
import { WindowsMediaSessionService } from './smtc-service'
import type { SystemMediaSessionAdapter } from './types'

export type { SystemMediaSessionAdapter } from './types'

function createUnsupportedAdapter(
  onStatusChanged: (status: SystemMediaStatusSnapshot) => void
): SystemMediaSessionAdapter {
  const status: SystemMediaStatusSnapshot = {
    supported: false,
    enabled: false,
    active: false,
    sourceApp: null,
    sourceLabel: null,
    lastSyncedAtMs: null,
    lastError: 'Automatic OS media session detection is supported on Windows (SMTC) and Linux (MPRIS).'
  }
  return {
    startIfEnabled: () => {},
    getStatus: () => status,
    setEnabled: () => {
      onStatusChanged(status)
      return status
    },
    pausePolling: () => {},
    resumeIfEnabled: () => {},
    pollNow: async () => {},
    controlPlayback: async () => {},
    dispose: () => {}
  }
}

export function createSystemMediaSessionService(
  stateStore: SharedStateStore,
  persistence: PersistenceContext | null,
  onStatusChanged: (status: SystemMediaStatusSnapshot) => void
): SystemMediaSessionAdapter {
  if (process.platform === 'win32') {
    return new WindowsMediaSessionService(stateStore, persistence, onStatusChanged)
  }
  if (process.platform === 'linux') {
    return new LinuxMprisMediaSessionService(stateStore, persistence, onStatusChanged)
  }
  return createUnsupportedAdapter(onStatusChanged)
}
