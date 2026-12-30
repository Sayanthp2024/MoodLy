import { app, globalShortcut } from 'electron'
import { join } from 'node:path'
import { ALLOWED_UNLOCK_SHORTCUT } from '@shared/index'
import { LocalMediaRegistry, registerMoodlyMediaScheme } from './audio/media-registry'
import { registerIpcHandlers } from './ipc/register-ipc'
import { AutoLyricsService } from './lyrics/auto-lyrics-service'
import { initializePersistence, type PersistenceContext } from './persistence'
import {
  installDefaultSessionSecurity,
  installSystemAudioLoopbackHandler
} from './security/policies'
import { SpotifyTokenVault } from './security/token-vault'
import { SpotifyService } from './spotify/spotify-service'
import {
  createSystemMediaSessionService,
  type SystemMediaSessionAdapter
} from './system-media'
import { SharedStateStore } from './state/shared-state'
import { WindowManager } from './windows/window-manager'

// Must execute synchronously before app `ready` for streaming + CORS Web Audio support.
registerMoodlyMediaScheme()
if (process.platform === 'linux') {
  // Improves transparent frameless Floating Mode compositing on X11 desktops.
  app.commandLine.appendSwitch('enable-transparent-visuals')
}

const hasSingleInstanceLock = app.requestSingleInstanceLock()

if (!hasSingleInstanceLock) {
  app.quit()
} else {
  let windowManager: WindowManager | null = null
  let persistence: PersistenceContext | null = null
  let stateStore: SharedStateStore | null = null
  let spotifyService: SpotifyService | null = null
  let smtcService: SystemMediaSessionAdapter | null = null
  const mediaRegistry = new LocalMediaRegistry()

  app.setName('MOODLY')
  app.setAppUserModelId('com.moodly.desktop')

  app.on('second-instance', () => {
    windowManager?.focusOrOpenPlayer()
  })

  app.on('before-quit', () => {
    windowManager?.markQuitting()
  })

  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
    smtcService?.dispose()
    smtcService = null
    spotifyService?.dispose()
    spotifyService = null
    persistence?.close()
    persistence = null
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })

  void app.whenReady().then(() => {
    installDefaultSessionSecurity()
    mediaRegistry.installProtocolHandler()

    let hydratedPrefs: ReturnType<PersistenceContext['preferences']['loadShellPreferences']> | null =
      null
    let initialLyrics = null
    try {
      persistence = initializePersistence()
      hydratedPrefs = persistence.preferences.loadShellPreferences()
      if (hydratedPrefs.activeLyricsTrackId) {
        initialLyrics = persistence.lyricsCache.getDocument(hydratedPrefs.activeLyricsTrackId)
      }
    } catch (error) {
      console.error('MOODLY failed to initialize SQLite persistence:', error)
      persistence = null
    }

    stateStore = new SharedStateStore({
      ...(hydratedPrefs?.manualMood !== undefined ? { manualMood: hydratedPrefs.manualMood } : {}),
      ...(hydratedPrefs?.typography ? { typography: hydratedPrefs.typography } : {}),
      ...(hydratedPrefs?.floating ? { floating: hydratedPrefs.floating } : {}),
      lyrics: initialLyrics,
      persistenceReady: persistence !== null
    })

    const preloadPath = join(__dirname, '../preload/index.js')
    const rendererHtmlPath = join(__dirname, '../renderer/index.html')
    const devRendererUrl =
      !app.isPackaged && process.env['ELECTRON_RENDERER_URL']
        ? process.env['ELECTRON_RENDERER_URL']
        : undefined

    windowManager = new WindowManager(
      {
        preloadPath,
        rendererHtmlPath,
        ...(devRendererUrl ? { devRendererUrl } : {})
      },
      stateStore
    )
    installSystemAudioLoopbackHandler(windowManager.getEntryFileUrl())

    stateStore.subscribe((nextState) => {
      windowManager?.broadcastState(nextState)
    })

    if (persistence) {
      const vault = new SpotifyTokenVault(persistence.preferences)
      spotifyService = new SpotifyService(vault, stateStore, persistence, (status) => {
        windowManager?.broadcastSpotifyStatus(status)
      })
    }

    smtcService = createSystemMediaSessionService(stateStore, persistence, (status) => {
      windowManager?.broadcastSystemMediaStatus(status)
    })

    const autoLyricsService = new AutoLyricsService(stateStore, persistence, (status) => {
      windowManager?.broadcastLyricsLookupStatus(status)
    })

    stateStore.subscribe((nextState) => {
      autoLyricsService.handleStateSnapshot(nextState)
    })

    registerIpcHandlers(
      stateStore,
      windowManager,
      persistence,
      mediaRegistry,
      spotifyService,
      smtcService,
      autoLyricsService
    )
    smtcService.startIfEnabled()

    // Global recovery shortcut so users can always restore mouse interaction
    // when Floating Mode is locked click-through.
    globalShortcut.register(ALLOWED_UNLOCK_SHORTCUT, () => {
      if (!stateStore) {
        return
      }
      const current = stateStore.getSnapshot()
      if (current.floating.clickThrough) {
        const updated = stateStore.updateFloatingConfig({ clickThrough: false })
        persistence?.preferences.saveFloatingConfig(updated.floating)
        windowManager?.applyFloatingConfig(updated.floating)
      } else {
        windowManager?.focusOrOpenPlayer()
      }
    })

    windowManager.openMode('player')
  })
}
