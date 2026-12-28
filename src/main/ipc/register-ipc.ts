import { app, dialog, ipcMain } from 'electron'
import {
  ALLOWED_UNLOCK_SHORTCUT,
  IPC_CHANNELS,
  LOCAL_AUDIO_EXTENSIONS,
  validateAudioFeatureSnapshot,
  validateFloatingConfigPatch,
  validateLocalDurationPayload,
  validateLocalPlaybackSyncPayload,
  validateLyricsImportText,
  validateLyricsOffsetPayload,
  validateNullableMoodId,
  validatePlaybackControlPayload,
  validateSetModeOpenPayload,
  validateTrackId,
  validateTypographyPatch,
  validateWindowActionPayload,
  type AppRuntimeInfo,
  type LocalOpenFileResult,
  type LyricsImportFileResult
} from '@shared/index'
import type { LocalMediaRegistry } from '../audio/media-registry'
import { ingestLyricsContent, ingestLyricsFromFilePath } from '../lyrics/import-service'
import type { PersistenceContext } from '../persistence'
import { assertTrustedIpcSender } from '../security/sender-guard'
import type { SharedStateStore } from '../state/shared-state'
import type { WindowManager } from '../windows/window-manager'

export function registerIpcHandlers(
  stateStore: SharedStateStore,
  windowManager: WindowManager,
  persistence: PersistenceContext | null,
  mediaRegistry: LocalMediaRegistry
): void {
  const entryFileUrl = windowManager.getEntryFileUrl()
  const guard = (event: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent): void => {
    assertTrustedIpcSender(
      event as Electron.IpcMainInvokeEvent,
      entryFileUrl,
      (id) => windowManager.isKnownWebContents(id)
    )
  }

  const requirePersistence = (): PersistenceContext => {
    if (!persistence) {
      throw new Error('Local SQLite persistence is not initialized.')
    }
    return persistence
  }

  async function resolveTrackLyrics(
    trackId: string,
    audioFilePath: string,
    title: string,
    artist: string | null
  ): Promise<{ lyrics: ReturnType<PersistenceContext['lyricsCache']['getDocument']>; autoLoaded: boolean }> {
    const ctx = requirePersistence()
    const siblingLrcPath = await mediaRegistry.discoverSiblingLrcPath(audioFilePath)
    if (siblingLrcPath) {
      try {
        const { document } = await ingestLyricsFromFilePath(ctx.lyricsCache, siblingLrcPath, {
          trackId,
          fallbackTitle: title,
          fallbackArtist: artist
        })
        return { lyrics: document, autoLoaded: true }
      } catch (err) {
        console.warn('MOODLY skipped unreadable sibling LRC file:', err)
      }
    }

    const cached = ctx.lyricsCache.getDocument(trackId)
    return { lyrics: cached, autoLoaded: false }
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

    const activeLocalTrack =
      stateStore.getSnapshot().playback.source === 'local'
        ? stateStore.getSnapshot().playback.track
        : null

    const { document, summary } = await ingestLyricsFromFilePath(
      ctx.lyricsCache,
      selectedPath,
      activeLocalTrack
        ? {
            trackId: activeLocalTrack.id,
            fallbackTitle: activeLocalTrack.title,
            fallbackArtist: activeLocalTrack.artists[0] ?? null
          }
        : undefined
    )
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

  ipcMain.handle(IPC_CHANNELS.LOCAL_OPEN_FILE, async (event) => {
    guard(event)
    const ctx = requirePersistence()
    const parentWindow = windowManager.getWindow('player') ?? undefined

    const dialogOptions: Electron.OpenDialogOptions = {
      title: 'Open Local Audio File',
      properties: ['openFile'],
      filters: [
        { name: 'Audio Files', extensions: [...LOCAL_AUDIO_EXTENSIONS] },
        { name: 'MP3 Audio', extensions: ['mp3'] },
        { name: 'FLAC Lossless', extensions: ['flac'] },
        { name: 'WAV Audio', extensions: ['wav'] },
        { name: 'M4A Audio', extensions: ['m4a'] },
        { name: 'OGG Audio', extensions: ['ogg'] }
      ]
    }

    const selection = parentWindow
      ? await dialog.showOpenDialog(parentWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions)

    const selectedPath = selection.canceled ? undefined : selection.filePaths[0]
    if (!selectedPath) {
      const result: LocalOpenFileResult = { status: 'cancelled' }
      return { result, state: stateStore.getSnapshot() }
    }

    const { track, filePath, format } = await mediaRegistry.registerFile(selectedPath)
    ctx.tracks.upsertLocalTrack({
      id: track.id,
      title: track.title,
      artists: track.artists,
      album: track.album,
      durationMs: track.durationMs,
      localPath: filePath,
      localFormat: format
    })

    const { lyrics, autoLoaded } = await resolveTrackLyrics(
      track.id,
      filePath,
      track.title,
      track.artists[0] ?? null
    )
    if (lyrics) {
      ctx.preferences.saveActiveLyricsTrackId(lyrics.trackId)
    }

    const state = stateStore.setActiveLocalTrack(track, lyrics)
    return {
      result: {
        status: 'opened',
        track,
        autoLoadedSiblingLrc: autoLoaded
      } satisfies LocalOpenFileResult,
      state
    }
  })

  ipcMain.handle(IPC_CHANNELS.LOCAL_LIST_RECENT, (event) => {
    guard(event)
    const ctx = requirePersistence()
    return ctx.tracks.listRecentLocalTracks()
  })

  ipcMain.handle(IPC_CHANNELS.LOCAL_LOAD_TRACK, async (event, rawTrackId: unknown) => {
    guard(event)
    const ctx = requirePersistence()
    const trackId = validateTrackId(rawTrackId)
    const record = ctx.tracks.getLocalTrackRecord(trackId)
    if (!record) {
      throw new Error('Requested local track was not found in the library.')
    }

    const { track } = await mediaRegistry.registerFile(record.localPath, {
      trackId: record.id,
      title: record.title,
      artists: record.artists,
      album: record.album,
      durationMs: record.durationMs
    })
    ctx.tracks.upsertLocalTrack({
      id: track.id,
      title: track.title,
      artists: track.artists,
      album: track.album,
      durationMs: track.durationMs,
      localPath: record.localPath,
      localFormat: record.localFormat
    })

    const { lyrics } = await resolveTrackLyrics(
      track.id,
      record.localPath,
      track.title,
      track.artists[0] ?? null
    )
    if (lyrics) {
      ctx.preferences.saveActiveLyricsTrackId(lyrics.trackId)
    }

    return stateStore.setActiveLocalTrack(track, lyrics)
  })

  ipcMain.handle(IPC_CHANNELS.LOCAL_REMOVE_TRACK, (event, rawTrackId: unknown) => {
    guard(event)
    const ctx = requirePersistence()
    const trackId = validateTrackId(rawTrackId)
    const removed = ctx.tracks.removeLocalTrack(trackId)
    const currentTrackId = stateStore.getSnapshot().playback.track?.id
    if (removed && currentTrackId === trackId) {
      return { removed, state: stateStore.clearLocalTrack() }
    }
    return { removed, state: stateStore.getSnapshot() }
  })

  ipcMain.handle(IPC_CHANNELS.LOCAL_CLEAR_TRACK, (event) => {
    guard(event)
    return stateStore.clearLocalTrack()
  })

  ipcMain.handle(IPC_CHANNELS.LOCAL_SYNC_PLAYBACK, (event, rawPayload: unknown) => {
    guard(event)
    const payload = validateLocalPlaybackSyncPayload(rawPayload)
    if (payload.durationMs > 0) {
      persistence?.tracks.updateDuration(payload.trackId, payload.durationMs)
    }
    return stateStore.syncLocalPlayback(payload)
  })

  ipcMain.handle(IPC_CHANNELS.LOCAL_REPORT_DURATION, (event, rawPayload: unknown) => {
    guard(event)
    const { trackId, durationMs } = validateLocalDurationPayload(rawPayload)
    persistence?.tracks.updateDuration(trackId, durationMs)
    return stateStore.updateLocalDuration(trackId, durationMs)
  })

  ipcMain.on(IPC_CHANNELS.AUDIO_PUBLISH_FEATURES, (event, rawFeatures: unknown) => {
    try {
      guard(event)
      const features = validateAudioFeatureSnapshot(rawFeatures)
      windowManager.broadcastAudioFeatures(features)
    } catch {
      // Drop malformed or unauthorized feature telemetry silently.
    }
  })
}
