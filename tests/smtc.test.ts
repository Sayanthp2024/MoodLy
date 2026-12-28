import { describe, expect, it } from 'vitest'
import {
  buildSystemMediaTrackId,
  formatSourceAppLabel,
  parseSmtcResponse
} from '../src/main/system-media/smtc-utils'

describe('Windows Media Session (SMTC) utilities', () => {
  it('formats common Windows AUMID source app identifiers cleanly', () => {
    expect(formatSourceAppLabel('SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify')).toBe('Spotify')
    expect(formatSourceAppLabel('AppleInc.AppleMusicWin!App')).toBe('Apple Music')
    expect(formatSourceAppLabel('chrome.exe')).toBe('Chrome')
    expect(formatSourceAppLabel('vlc.exe')).toBe('VLC')
  })

  it('builds deterministic track IDs so attached lyrics and mood overrides persist', () => {
    const a = buildSystemMediaTrackId('SpotifyAB.SpotifyMusic!Spotify', 'Ranjith Govind', 'Jingunamani')
    const b = buildSystemMediaTrackId('spotifyab.spotifymusic!spotify', 'ranjith govind', 'jingunamani')
    expect(a).toBe(b)
    expect(a.startsWith('smtc:')).toBe(true)
  })

  it('parses active WinRT SMTC payloads and rejects inactive/empty ones', () => {
    expect(parseSmtcResponse({ active: false })).toBeNull()
    expect(parseSmtcResponse({ active: true, title: '   ' })).toBeNull()

    const parsed = parseSmtcResponse({
      active: true,
      sourceApp: 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify',
      title: 'Jingunamani',
      artist: 'Ranjith Govind',
      album: 'Jilla',
      status: 'Playing',
      positionMs: 85172,
      durationMs: 258000,
      thumbnailDataUrl: 'data:image/jpeg;base64,/9j/4AAQ'
    })

    expect(parsed).not.toBeNull()
    expect(parsed?.sourceLabel).toBe('Spotify')
    expect(parsed?.track.source).toBe('system-media')
    expect(parsed?.track.title).toBe('Jingunamani')
    expect(parsed?.track.artists).toEqual(['Ranjith Govind'])
    expect(parsed?.track.artworkUrl).toBe('data:image/jpeg;base64,/9j/4AAQ')
    expect(parsed?.status).toBe('playing')
    expect(parsed?.positionMs).toBe(85172)
    expect(parsed?.durationMs).toBe(258000)

    // Reject non-image data URIs
    const unsafeThumb = parseSmtcResponse({
      active: true,
      title: 'Test',
      thumbnailDataUrl: 'javascript:alert(1)'
    })
    expect(unsafeThumb?.track.artworkUrl).toBeNull()
  })
})
