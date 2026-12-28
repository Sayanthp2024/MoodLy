export function buildContentSecurityPolicy(devOrigin: string | null): string {
  if (devOrigin) {
    const wsOrigin = devOrigin.replace(/^http/, 'ws')
    return [
      "default-src 'none'",
      `script-src 'self' 'unsafe-inline' ${devOrigin}`,
      `style-src 'self' 'unsafe-inline' ${devOrigin}`,
      `font-src 'self' ${devOrigin} data:`,
      `img-src 'self' ${devOrigin} data:`,
      `connect-src 'self' ${devOrigin} ${wsOrigin}`,
      "media-src 'self' moodly-media:",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'"
    ].join('; ')
  }

  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data:",
    "media-src 'self' moodly-media:",
    "connect-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'"
  ].join('; ')
}

export function isTrustedNavigationUrl(
  targetUrl: string,
  prodEntryFileUrl: string,
  devOrigin: string | null
): boolean {
  try {
    const parsed = new URL(targetUrl)
    if (devOrigin) {
      return parsed.origin === devOrigin
    }
    const expected = new URL(prodEntryFileUrl)
    const normalizePath = (p: string): string =>
      process.platform === 'win32' ? p.toLowerCase() : p
    return (
      parsed.protocol === 'file:' &&
      normalizePath(parsed.pathname) === normalizePath(expected.pathname)
    )
  } catch {
    return false
  }
}
