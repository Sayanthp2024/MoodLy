import type { IpcMainInvokeEvent } from 'electron'
import { isTrustedNavigationUrl } from './policies'

export function assertTrustedIpcSender(
  event: IpcMainInvokeEvent,
  prodEntryFileUrl: string,
  isKnownSender: (webContentsId: number) => boolean
): void {
  if (!isKnownSender(event.sender.id)) {
    throw new Error('Rejected IPC call from unregistered renderer WebContents.')
  }

  const frameUrl = event.senderFrame?.url ?? ''
  if (!frameUrl || !isTrustedNavigationUrl(frameUrl, prodEntryFileUrl)) {
    throw new Error('Rejected IPC call from untrusted frame origin.')
  }
}
