import { app, dialog, ipcMain } from 'electron'
import {
  ALLOWED_UNLOCK_SHORTCUT,
  IPC_CHANNELS,
  validateFloatingConfigPatch,
  validateLyricsImportText,
  validateLyricsOffsetPayload,
  validateNullableMoodId,
  validatePlaybackControlPayload,
  validateSetModeOpenPayload,
  validateTrackId,
  validateTypographyPatch,
  validateWindowActionPayload,
  type AppRuntimeInfo,
  type LyricsImportFileResult
} from '@shared/index'
import { ingestLyricsContent, ingestLyricsFromFilePath } from '../lyrics/import-service'
import type { PersistenceContext } from '../persistence'
import { assertTrustedIpcSender } from '../security/sender-guard'
import type { SharedStateStore } from '../state/shared-state'
import type { WindowManager } from '../windows/window-manager'

export function registerIpcHandlers(
  stateStore: SharedStateStore,
  windowManager: WindowManager,
  persistence: PersistenceContext | null
): void {
  const entryFileUrl = windowManager.getEntryFileUrl()
  const guard = (event: Electron.IpcMainInvokeEvent): void => {
    assertTrustedIpcSender(event, entryFileUrl, (id) => windowManager.isKnownWebContents(id))
  }

  const requirePersistence = (): PersistenceContext => {
    if (!persistence) {
      throw new Error('Local SQLite persistence is not initialized.')
    }
    return persistence
  }

  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, (event): AppRuntimeInfo => {
    guard(event)
    return {
      appName: app.getName(),
      version: app.getVersion(),
      electronVersion: process.versions.electron,
      chromeVersion: process.versions.chrome,
      nodeVersion: process.versions.node,
      platform: process.platform,
      arch: process.arch,
      unlockShortcut: ALLOWED_UNLOCK_SHORTCUT
    }
  })

  ipcMain.handle(IPC_CHANNELS.STATE_GET, (event) => {
    guard(event)
    return stateStore.getSnapshot()
  })

  ipcMain.handle(IPC_CHANNELS.MOOD_SET_MANUAL, (event, rawMoodId: unknown) => {
    guard(event)
    const moodId = validateNullableMoodId(rawMoodId)
    persistence?.preferences.saveManualMood(moodId)
    return stateStore.setManualMood(moodId)
  })

  ipcMain.handle(IPC_CHANNELS.TYPOGRAPHY_UPDATE, (event, rawPatch: unknown) => {
    guard(event)
    const patch = validateTypographyPatch(rawPatch)
    const nextState = stateStore.updateTypography(patch)
    persistence?.preferences.saveTypography(nextState.typography)
    return nextState
  })

  ipcMain.handle(IPC_CHANNELS.TYPOGRAPHY_RESET, (event) => {
    guard(event)
    const nextState = stateStore.resetTypography()
    persistence?.preferences.saveTypography(nextState.typography)
    return nextState
  })

  ipcMain.handle(IPC_CHANNELS.FLOATING_UPDATE_CONFIG, (event, rawPatch: unknown) => {
    guard(event)
    const patch = validateFloatingConfigPatch(rawPatch)
    const nextState = stateStore.updateFloatingConfig(patch)
    persistence?.preferences.saveFloatingConfig(nextState.floating)
    if (typeof patch.visible === 'boolean') {
      windowManager.setModeOpen('floating', patch.visible)
    }
    windowManager.applyFloatingConfig(nextState.floating)
    return stateStore.getSnapshot()
  })

  ipcMain.handle(IPC_CHANNELS.WINDOW_SET_MODE_OPEN, (event, rawPayload: unknown) => {
    guard(event)
    const { mode, open } = validateSetModeOpenPayload(rawPayload)
    windowManager.setModeOpen(mode, open)
    return stateStore.getSnapshot()
  })

  ipcMain.handle(IPC_CHANNELS.WINDOW_ACTION, (event, rawPayload: unknown) => {
    guard(event)
    const { mode, action } = validateWindowActionPayload(rawPayload)
    windowManager.performAction(mode, action)
  })

  ipcMain.handle(IPC_CHANNELS.LYRICS_IMPORT_FILE, async (event) => {
    guard(event)
    const ctx = requirePersistence()
    const parentWindow = windowManager.getWindow('player') ?? undefined

    const dialogOptions: Electron.OpenDialogOptions = {
      title: 'Import LRC or Plain Text Lyrics',
      properties: ['openFile'],
      filters: [
        { name: 'Lyrics Files', extensions: ['lrc', 'txt'] },
        { name: 'LRC Synchronized Lyrics', extensions: ['lrc'] },
        { name: 'Plain Text', extensions: ['txt'] }
      ]
    }

    const selection = parentWindow
      ? await dialog.showOpenDialog(parentWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions)

    const selectedPath = selection.canceled ? undefined : selection.filePaths[0]
    if (!selectedPath) {
      const result: LyricsImportFileResult = { status: 'cancelled' }
      return { result, state: stateStore.getSnapshot() }
    }

    const { document, summary } = await ingestLyricsFromFilePath(ctx.lyricsCache, selectedPath)
    ctx.preferences.saveActiveLyricsTrackId(document.trackId)
    const state = stateStore.setActiveLyrics(document)
    return {
      result: { status: 'imported', summary } satisfies LyricsImportFileResult,
      state
    }
  })

  ipcMain.handle(IPC_CHANNELS.LYRICS_IMPORT_TEXT, (event, rawInput: unknown) => {
    guard(event)
    const ctx = requirePersistence()
    const input = validateLyricsImportText(rawInput)
    const { document, summary } = ingestLyricsContent(ctx.lyricsCache, input)
    ctx.preferences.saveActiveLyricsTrackId(document.trackId)
    const state = stateStore.setActiveLyrics(document)
    return { summary, state }
  })

  ipcMain.handle(IPC_CHANNELS.LYRICS_LIST_CACHED, (event) => {
    guard(event)
    const ctx = requirePersistence()
    return ctx.lyricsCache.listSummaries()
  })

  ipcMain.handle(IPC_CHANNELS.LYRICS_LOAD_CACHED, (event, rawTrackId: unknown) => {
    guard(event)
    const ctx = requirePersistence()
    const trackId = validateTrackId(rawTrackId)
    const doc = ctx.lyricsCache.getDocument(trackId)
    if (!doc) {
      throw new Error('Requested lyrics entry was not found in the local cache.')
    }
    ctx.preferences.saveActiveLyricsTrackId(doc.trackId)
    return stateStore.setActiveLyrics(doc)
  })

  ipcMain.handle(IPC_CHANNELS.LYRICS_DELETE_CACHED, (event, rawTrackId: unknown) => {
    guard(event)
    const ctx = requirePersistence()
    const trackId = validateTrackId(rawTrackId)
    const deleted = ctx.lyricsCache.deleteDocument(trackId)
    const activeTrackId = stateStore.getSnapshot().lyrics?.trackId
    if (deleted && activeTrackId === trackId) {
      ctx.preferences.saveActiveLyricsTrackId(null)
      return { deleted, state: stateStore.setActiveLyrics(null) }
    }
    return { deleted, state: stateStore.getSnapshot() }
  })

  ipcMain.handle(IPC_CHANNELS.LYRICS_SET_OFFSET, (event, rawPayload: unknown) => {
    guard(event)
    const ctx = requirePersistence()
    const { trackId, offsetMs } = validateLyricsOffsetPayload(rawPayload)
    ctx.lyricsCache.updateOffset(trackId, offsetMs)
    return stateStore.updateActiveLyricsOffset(trackId, offsetMs)
  })

  ipcMain.handle(IPC_CHANNELS.LYRICS_CLEAR_ACTIVE, (event) => {
    guard(event)
    persistence?.preferences.saveActiveLyricsTrackId(null)
    return stateStore.setActiveLyrics(null)
  })

  ipcMain.handle(IPC_CHANNELS.PLAYBACK_CONTROL, (event, rawPayload: unknown) => {
    guard(event)
    const payload = validatePlaybackControlPayload(rawPayload)
    return stateStore.controlPlayback(payload)
  })
}
