import { describe, expect, it } from 'vitest'
import { buildContentSecurityPolicy, isTrustedNavigationUrl } from '../src/main/security/csp'
import { SharedStateStore } from '../src/main/state/shared-state'
import { buildHardenedWebPreferences, buildWindowOptions } from '../src/main/windows/window-options'

describe('Electron security & window configuration', () => {
  it('enforces contextIsolation, sandbox, and disabled nodeIntegration', () => {
    const prefs = buildHardenedWebPreferences('C:/app/out/preload/index.js')
    expect(prefs.contextIsolation).toBe(true)
    expect(prefs.sandbox).toBe(true)
    expect(prefs.nodeIntegration).toBe(false)
    expect(prefs.nodeIntegrationInWorker).toBe(false)
    expect(prefs.nodeIntegrationInSubFrames).toBe(false)
    expect(prefs.webSecurity).toBe(true)
    expect(prefs.webviewTag).toBe(false)
  })

  it('configures Floating Mode as transparent, frameless, always-on-top overlay', () => {
    const opts = buildWindowOptions({
      mode: 'floating',
      preloadPath: 'C:/app/out/preload/index.js',
      backgroundColor: '#090708',
      workArea: { x: 0, y: 0, width: 1920, height: 1080 }
    })
    expect(opts.transparent).toBe(true)
    expect(opts.frame).toBe(false)
    expect(opts.alwaysOnTop).toBe(true)
    expect(opts.skipTaskbar).toBe(true)
    expect(opts.backgroundColor).toBe('#00000000')
  })

  it('disables background throttling only on Player so audio analysis runs behind Wallpaper Mode', () => {
    const playerOpts = buildWindowOptions({
      mode: 'player',
      preloadPath: 'C:/app/out/preload/index.js',
      backgroundColor: '#090708'
    })
    const floatingOpts = buildWindowOptions({
      mode: 'floating',
      preloadPath: 'C:/app/out/preload/index.js',
      backgroundColor: '#090708'
    })
    expect(playerOpts.webPreferences?.backgroundThrottling).toBe(false)
    expect(floatingOpts.webPreferences?.backgroundThrottling).not.toBe(false)
  })

  it('builds strict production CSP with no unsafe-eval or external origins', () => {
    const csp = buildContentSecurityPolicy(null)
    expect(csp).toContain("script-src 'self'")
    expect(csp).toContain("media-src 'self' moodly-media:")
    expect(csp).toContain("connect-src 'none'")
    expect(csp).not.toContain('unsafe-eval')
    expect(csp).not.toContain('localhost')
  })

  it('allows only exact trusted entry URLs for navigation and IPC sender checks', () => {
    const entry = 'file:///C:/Users/example/moodly/out/renderer/index.html'
    expect(isTrustedNavigationUrl(`${entry}#floating`, entry, null)).toBe(true)
    expect(isTrustedNavigationUrl('https://evil.example/payload', entry, null)).toBe(false)
    expect(isTrustedNavigationUrl('file:///C:/Windows/System32/drivers/etc/hosts', entry, null)).toBe(
      false
    )
    expect(isTrustedNavigationUrl('http://127.0.0.1:5173/#player', entry, 'http://127.0.0.1:5173')).toBe(
      true
    )
    expect(isTrustedNavigationUrl('http://127.0.0.1:9999/#player', entry, 'http://127.0.0.1:5173')).toBe(
      false
    )
  })
})

describe('SharedStateStore synchronization', () => {
  it('increments revisions and notifies subscribers across mood, typography, and window changes', () => {
    const store = new SharedStateStore()
    const revisions: number[] = []
    const unsubscribe = store.subscribe((state) => {
      revisions.push(state.revision)
    })

    const initial = store.getSnapshot().revision
    store.setManualMood('dreamy')
    store.updateTypography({ scale: 1.2, useExperimentalFace: true })
    store.updateWindowStatus({ floatingOpen: true })
    store.resetTypography()
    unsubscribe()

    expect(store.getSnapshot().revision).toBe(initial + 4)
    expect(store.getSnapshot().mood.moodId).toBe('dreamy')
    expect(store.getSnapshot().floating.visible).toBe(true)
    expect(store.getSnapshot().typography.useExperimentalFace).toBe(false)
    expect(revisions).toHaveLength(4)
  })
})
