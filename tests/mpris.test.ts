import { describe, expect, it } from 'vitest'
import {
  formatMprisSourceLabel,
  isAllowedMprisArtUrl,
  MPRIS_FIELD_SEP,
  parsePlayerctlLine,
  selectPreferredMprisSnapshot,
  sniffImageMimeType
} from '../src/main/system-media/mpris-utils'

function makeLine(parts: readonly string[]): string {
  return parts.join(MPRIS_FIELD_SEP)
}

describe('Linux MPRIS media session utilities', () => {
  it('parses playerctl output cleanly and converts microseconds to milliseconds', () => {
    const line = makeLine([
      'spotify',
      'Playing',
      'Night Drive',
      'Synth Artist',
      'Neon Tape',
      '42500000',
      '185000000',
      'https://i.scdn.co/image/abc123'
    ])

    const parsed = parsePlayerctlLine(line)
    expect(parsed).not.toBeNull()
    expect(parsed?.sourceApp).toBe('mpris:spotify')
    expect(parsed?.sourceLabel).toBe('Spotify')
    expect(parsed?.status).toBe('playing')
    expect(parsed?.positionMs).toBe(42500)
    expect(parsed?.durationMs).toBe(185000)
    expect(parsed?.track.id.startsWith('smtc:')).toBe(true)
    expect(parsed?.track.album).toBe('Neon Tape')
    expect(parsed?.artUrl).toBe('https://i.scdn.co/image/abc123')
  })

  it('prefers playing players over paused ones and Spotify on ties', () => {
    const vlcPaused = makeLine(['vlc', 'Paused', 'Film Score', 'Composer', '', '10000000', '90000000', ''])
    const firefoxPlaying = makeLine(['firefox', 'Playing', 'Live Set', 'DJ', '', '5000000', '120000000', ''])
    const spotifyPlaying = makeLine(['spotify', 'Playing', 'Chorus', 'Band', '', '8000000', '200000000', ''])

    const output = [vlcPaused, firefoxPlaying, spotifyPlaying].join('\n')
    const chosen = selectPreferredMprisSnapshot(output)
    expect(chosen?.sourceLabel).toBe('Spotify')
    expect(chosen?.status).toBe('playing')

    const onlyStopped = makeLine(['vlc', 'Stopped', 'Old Track', 'Artist', '', '0', '0', ''])
    expect(selectPreferredMprisSnapshot(onlyStopped)).toBeNull()
  })

  it('validates allowed artwork URLs, sniffs image magic bytes, and labels Linux players', () => {
    expect(isAllowedMprisArtUrl('https://i.scdn.co/image/1')).toBe(true)
    expect(isAllowedMprisArtUrl('file:///home/user/.cache/art.png')).toBe(true)
    expect(isAllowedMprisArtUrl('javascript:alert(1)')).toBe(false)
    expect(isAllowedMprisArtUrl('data:image/png;base64,abc')).toBe(false)

    expect(formatMprisSourceLabel('chromium')).toBe('Chromium')
    expect(formatMprisSourceLabel('rhythmbox')).toBe('Rhythmbox')
    expect(formatMprisSourceLabel('mpv')).toBe('mpv')

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])
    const webp = Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary')
    expect(sniffImageMimeType(png)).toBe('image/png')
    expect(sniffImageMimeType(jpeg)).toBe('image/jpeg')
    expect(sniffImageMimeType(webp)).toBe('image/webp')
    expect(sniffImageMimeType(Buffer.from('not-an-image'))).toBeNull()
  })
})
