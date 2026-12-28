import type { BrowserWindowConstructorOptions, WebPreferences } from 'electron'
import type { PresentationMode } from '@shared/index'

export interface WindowOptionsParams {
  readonly mode: PresentationMode
  readonly preloadPath: string
  readonly backgroundColor: string
  readonly workArea?: {
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
  }
}

export function buildHardenedWebPreferences(preloadPath: string): WebPreferences {
  return {
    preload: preloadPath,
    contextIsolation: true,
    nodeIntegration: false,
    nodeIntegrationInWorker: false,
    nodeIntegrationInSubFrames: false,
    sandbox: true,
    webSecurity: true,
    allowRunningInsecureContent: false,
    webviewTag: false,
    spellcheck: false
  }
}

export function buildWindowOptions(params: WindowOptionsParams): BrowserWindowConstructorOptions {
  const webPreferences = buildHardenedWebPreferences(params.preloadPath)

  switch (params.mode) {
    case 'player':
      return {
        title: 'MOODLY',
        width: 1220,
        height: 760,
        minWidth: 880,
        minHeight: 560,
        show: false,
        frame: false,
        backgroundColor: params.backgroundColor,
        autoHideMenuBar: true,
        // Keep the single Web Audio analyzer ticking when Player is minimized or occluded by Wallpaper Mode.
        webPreferences: {
          ...webPreferences,
          backgroundThrottling: false
        }
      }

    case 'floating': {
      const width = 760
      const height = 220
      const x = params.workArea
        ? Math.round(params.workArea.x + (params.workArea.width - width) / 2)
        : undefined
      const y = params.workArea
        ? Math.round(params.workArea.y + params.workArea.height - height - 64)
        : undefined

      return {
        title: 'MOODLY — Floating',
        width,
        height,
        minWidth: 380,
        minHeight: 130,
        ...(x !== undefined ? { x } : {}),
        ...(y !== undefined ? { y } : {}),
        show: false,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        hasShadow: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: true,
        maximizable: false,
        fullscreenable: false,
        webPreferences
      }
    }

    case 'wallpaper':
      return {
        title: 'MOODLY — Wallpaper',
        width: params.workArea?.width ?? 1280,
        height: params.workArea?.height ?? 720,
        show: false,
        frame: false,
        fullscreen: true,
        backgroundColor: params.backgroundColor,
        autoHideMenuBar: true,
        webPreferences
      }
  }
}
