import { app, session, type BrowserWindow, type Session } from 'electron'
import { buildContentSecurityPolicy, isTrustedNavigationUrl as checkTrustedUrl } from './csp'

export { buildContentSecurityPolicy } from './csp'

const DEV_RENDERER_URL = process.env['ELECTRON_RENDERER_URL']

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
