import { app, session, type BrowserWindow, type Session } from 'electron'
import { buildContentSecurityPolicy, isTrustedNavigationUrl as checkTrustedUrl } from './csp'

export { buildContentSecurityPolicy } from './csp'

const DEV_RENDERER_URL = process.env['ELECTRON_RENDERER_URL']
let loopbackArmedUntilMs = 0

/**
 * Arms a single-use, 10-second grant for Windows WASAPI loopback audio capture.
 * Called strictly from a validated IPC handler after explicit user opt-in.
 */
export function armSystemAudioLoopback(): void {
  if (process.platform !== 'win32') {
    loopbackArmedUntilMs = 0
    return
  }
  loopbackArmedUntilMs = Date.now() + 10_000
}

export function clearSystemAudioLoopbackArm(): void {
  loopbackArmedUntilMs = 0
}

function getDevOrigin(): string | null {
  if (!DEV_RENDERER_URL || app.isPackaged) {
    return null
  }
  try {
    return new URL(DEV_RENDERER_URL).origin
  } catch {
    return null
  }
}

export function isTrustedNavigationUrl(targetUrl: string, prodEntryFileUrl: string): boolean {
  return checkTrustedUrl(targetUrl, prodEntryFileUrl, getDevOrigin())
}

export function configureSessionSecurity(targetSession: Session): void {
  const csp = buildContentSecurityPolicy(getDevOrigin())

  targetSession.setPermissionCheckHandler(() => false)
  targetSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false)
  })

  targetSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = { ...details.responseHeaders }
    responseHeaders['Content-Security-Policy'] = [csp]
    responseHeaders['X-Content-Type-Options'] = ['nosniff']
    callback({ responseHeaders })
  })
}

export function installDefaultSessionSecurity(): void {
  configureSessionSecurity(session.defaultSession)
}

/**
 * Installs strictly scoped security handlers solely for opt-in Windows audio-only
 * WASAPI loopback beat analysis. Video capture, screen capture, mic, camera, and
 * all other permissions remain unconditionally denied.
 */
export function installSystemAudioLoopbackHandler(prodEntryFileUrl: string): void {
  const targetSession = session.defaultSession

  targetSession.setPermissionRequestHandler((_webContents, permission, callback, details) => {
    const isWin = process.platform === 'win32'
    const isArmed = Date.now() <= loopbackArmedUntilMs
    const requestingUrl = details?.requestingUrl ?? ''
    const isTrusted = requestingUrl.length > 0 && isTrustedNavigationUrl(requestingUrl, prodEntryFileUrl)

    if (isWin && isArmed && permission === 'display-capture' && isTrusted) {
      callback(true)
      return
    }
    callback(false)
  })

  targetSession.setDisplayMediaRequestHandler((request, callback) => {
    const isWin = process.platform === 'win32'
    const isArmed = Date.now() <= loopbackArmedUntilMs
    const frameUrl = request.frame?.url ?? ''
    const isTrusted = frameUrl.length > 0 && isTrustedNavigationUrl(frameUrl, prodEntryFileUrl)

    // Strictly audio-only loopback — never grant video or screen sources.
    if (!isWin || !isArmed || !request.audioRequested || request.videoRequested || !isTrusted) {
      callback(null)
      return
    }

    // Consume the one-shot arm immediately so no background script can reuse it.
    loopbackArmedUntilMs = 0
    callback({ audio: 'loopback' })
  })
}

export function hardenWindowWebContents(win: BrowserWindow, prodEntryFileUrl: string): void {
  const { webContents } = win

  webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  webContents.on('will-navigate', (event, targetUrl) => {
    if (!isTrustedNavigationUrl(targetUrl, prodEntryFileUrl)) {
      event.preventDefault()
    }
  })

  webContents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })
}
