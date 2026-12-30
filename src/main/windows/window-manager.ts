import { BrowserWindow, screen } from 'electron'
import { pathToFileURL } from 'node:url'
import {
  IPC_CHANNELS,
  MOOD_PROFILES,
  type FloatingOverlayConfig,
  type PresentationMode,
  type SharedAppState,
  type WindowAction
} from '@shared/index'
import { hardenWindowWebContents } from '../security/policies'
import type { SharedStateStore } from '../state/shared-state'
import { buildWindowOptions } from './window-options'

export interface WindowManagerConfig {
  readonly preloadPath: string
  readonly rendererHtmlPath: string
  readonly devRendererUrl?: string
}

export class WindowManager {
  private readonly windows = new Map<PresentationMode, BrowserWindow>()
  private readonly prodEntryFileUrl: string
  private isQuitting = false

  constructor(
    private readonly config: WindowManagerConfig,
    private readonly stateStore: SharedStateStore
  ) {
    this.prodEntryFileUrl = pathToFileURL(config.rendererHtmlPath).toString()
  }

  getEntryFileUrl(): string {
    return this.prodEntryFileUrl
  }

  getWindow(mode: PresentationMode): BrowserWindow | null {
    const win = this.windows.get(mode)
    return win && !win.isDestroyed() ? win : null
  }

  isKnownWebContents(webContentsId: number): boolean {
    for (const win of this.windows.values()) {
      if (!win.isDestroyed() && win.webContents.id === webContentsId) {
        return true
      }
    }
    return false
  }

  markQuitting(): void {
    this.isQuitting = true
  }

  broadcastState(state: SharedAppState): void {
    for (const win of this.windows.values()) {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.STATE_CHANGED, state)
      }
    }
  }

  broadcastAudioFeatures(features: import('@shared/index').AudioFeatureSnapshot): void {
    for (const [mode, win] of this.windows.entries()) {
      // Player owns the Web Audio analyzer directly; push only to auxiliary modes.
      if (mode !== 'player' && !win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.AUDIO_FEATURES_CHANGED, features)
      }
    }
  }

  broadcastSpotifyStatus(status: import('@shared/index').SpotifyStatusSnapshot): void {
    for (const win of this.windows.values()) {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.SPOTIFY_STATUS_CHANGED, status)
      }
    }
  }

  broadcastSystemMediaStatus(status: import('@shared/index').SystemMediaStatusSnapshot): void {
    for (const win of this.windows.values()) {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.SMTC_STATUS_CHANGED, status)
      }
    }
  }

  broadcastLyricsLookupStatus(status: import('@shared/index').LyricsLookupStatusSnapshot): void {
    for (const win of this.windows.values()) {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.LYRICS_LOOKUP_STATUS_CHANGED, status)
      }
    }
  }

  applyFloatingConfig(config: FloatingOverlayConfig): void {
    const win = this.windows.get('floating')
    if (!win || win.isDestroyed()) {
      return
    }
    const isWayland = process.platform === 'linux' && Boolean(process.env['WAYLAND_DISPLAY'])
    try {
      const level = config.alwaysOnTop
        ? isWayland
          ? 'floating'
          : 'screen-saver'
        : 'normal'
      win.setAlwaysOnTop(config.alwaysOnTop, level)
      // Wayland compositors may disallow forwarded click-through events; ignore gracefully.
      win.setIgnoreMouseEvents(config.clickThrough, { forward: !isWayland })
    } catch {
      // Non-fatal platform compositor limitation.
    }
  }

  openMode(mode: PresentationMode): BrowserWindow {
    const existing = this.windows.get(mode)
    if (existing && !existing.isDestroyed()) {
      if (existing.isMinimized()) {
        existing.restore()
      }
      if (mode === 'floating') {
        this.applyFloatingConfig(this.stateStore.getSnapshot().floating)
      }
      existing.show()
      if (mode !== 'floating') {
        existing.focus()
      }
      return existing
    }

    const activeMood = this.stateStore.getSnapshot().mood.moodId
    const backgroundColor = MOOD_PROFILES[activeMood].palette.background
    const primaryDisplay = screen.getPrimaryDisplay()

    const win = new BrowserWindow(
      buildWindowOptions({
        mode,
        preloadPath: this.config.preloadPath,
        backgroundColor,
        workArea: primaryDisplay.workArea
      })
    )

    hardenWindowWebContents(win, this.prodEntryFileUrl)
    this.windows.set(mode, win)
    this.attachWindowEvents(mode, win)
    this.updateWindowStatus(mode, true, win.isMaximized())

    if (mode === 'floating') {
      this.applyFloatingConfig(this.stateStore.getSnapshot().floating)
    }

    void this.loadRenderer(win, mode)
    return win
  }

  closeMode(mode: PresentationMode): void {
    const win = this.windows.get(mode)
    if (!win || win.isDestroyed()) {
      this.updateWindowStatus(mode, false, false)
      return
    }
    win.close()
  }

  setModeOpen(mode: PresentationMode, open: boolean): void {
    if (open) {
      this.openMode(mode)
      return
    }
    if (mode === 'player') {
      // Closing the primary Player window closes auxiliary windows cleanly.
      this.closeAllAuxiliaryWindows()
    }
    this.closeMode(mode)
  }

  performAction(mode: PresentationMode, action: WindowAction): void {
    const win = this.windows.get(mode)
    if (!win || win.isDestroyed()) {
      return
    }

    switch (action) {
      case 'minimize':
        win.minimize()
        break
      case 'toggle-maximize':
        if (win.isMaximizable()) {
          if (win.isMaximized()) {
            win.unmaximize()
          } else {
            win.maximize()
          }
        }
        break
      case 'close':
        this.setModeOpen(mode, false)
        break
    }
  }

  focusOrOpenPlayer(): void {
    const player = this.openMode('player')
    if (player.isMinimized()) {
      player.restore()
    }
    player.focus()
  }

  closeAllAuxiliaryWindows(): void {
    for (const auxMode of ['floating', 'wallpaper'] as const) {
      const auxWin = this.windows.get(auxMode)
      if (auxWin && !auxWin.isDestroyed()) {
        auxWin.close()
      }
    }
  }

  private async loadRenderer(win: BrowserWindow, mode: PresentationMode): Promise<void> {
    if (this.config.devRendererUrl) {
      const target = `${this.config.devRendererUrl}#${mode}`
      await win.loadURL(target)
    } else {
      await win.loadFile(this.config.rendererHtmlPath, { hash: mode })
    }
  }

  private attachWindowEvents(mode: PresentationMode, win: BrowserWindow): void {
    win.once('ready-to-show', () => {
      if (win.isDestroyed()) {
        return
      }
      if (mode === 'floating') {
        win.showInactive()
      } else {
        win.show()
        win.focus()
      }
    })

    if (mode === 'player') {
      win.on('maximize', () => {
        this.updateWindowStatus('player', true, true)
      })
      win.on('unmaximize', () => {
        this.updateWindowStatus('player', true, false)
      })
    }

    if (mode === 'wallpaper') {
      win.webContents.on('before-input-event', (event, input) => {
        if (input.type === 'keyDown' && input.key === 'Escape') {
          event.preventDefault()
          this.closeMode('wallpaper')
        }
      })
    }

    win.on('closed', () => {
      this.windows.delete(mode)
      this.updateWindowStatus(mode, false, false)

      if (mode === 'player' && !this.isQuitting) {
        this.closeAllAuxiliaryWindows()
      }
    })
  }

  private updateWindowStatus(
    mode: PresentationMode,
    open: boolean,
    maximized: boolean
  ): void {
    switch (mode) {
      case 'player':
        this.stateStore.updateWindowStatus({ playerOpen: open, playerMaximized: maximized })
        break
      case 'floating':
        this.stateStore.updateWindowStatus({ floatingOpen: open })
        break
      case 'wallpaper':
        this.stateStore.updateWindowStatus({ wallpaperOpen: open })
        break
    }
  }
}
