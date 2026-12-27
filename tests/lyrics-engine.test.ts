import { describe, expect, it } from 'vitest'
import {
  computePlaybackPositionMs,
  formatTimestampMs,
  parseLrcContent,
  parseLrcTimestamp,
  parseLyricsAuto,
  resolveActiveLyricFrame
} from '@shared/index'

const SAMPLE_LRC = `\uFEFF[ti:Nocturne Test]
[ar:MOODLY Lab]
[al:Stage Two]
[by:Test Author]
[offset:500]
[length:00:40.00]
[00:05.5]First line at five and a half
[00:12.00][00:25.00]Repeated chorus phrase
[00:18.250]
[00:30.00]Final quiet line
`

describe('LRC parser & plain text fallback', () => {
  it('parses variable-precision LRC timestamps accurately', () => {
    expect(parseLrcTimestamp('00', '05', '5')).toBe(5500)
    expect(parseLrcTimestamp('01', '02', '34')).toBe(62340)
    expect(parseLrcTimestamp('02', '10', '987')).toBe(130987)
    expect(parseLrcTimestamp('105', '00')).toBe(6_300_000)
    expect(parseLrcTimestamp('00', '60', '00')).toBeNull()
  })

  it('extracts metadata, expands multi-timestamps, sorts chronologically, and handles BOM/breaks', () => {
    const doc = parseLrcContent(SAMPLE_LRC, { trackId: 'test:1', source: 'imported' })
    expect(doc.format).toBe('lrc')
    expect(doc.title).toBe('Nocturne Test')
    expect(doc.artist).toBe('MOODLY Lab')
    expect(doc.album).toBe('Stage Two')
    expect(doc.attribution).toBe('Test Author')
    expect(doc.offsetMs).toBe(500)
    expect(doc.durationMs).toBe(40_000)

    expect(doc.lines.map((l) => [l.timeMs, l.text])).toEqual([
      [5500, 'First line at five and a half'],
      [12000, 'Repeated chorus phrase'],
      [18250, ''],
      [25000, 'Repeated chorus phrase'],
      [30000, 'Final quiet line']
    ])
    expect(doc.lines[0]?.endTimeMs).toBe(12000)
    expect(doc.lines[4]?.endTimeMs).toBe(40000)
  })

  it('falls back to unsynchronized plain text when no LRC timestamps exist', () => {
    const doc = parseLyricsAuto('Line one\n\nLine two\nLine three', {
      trackId: 'plain:1',
      source: 'imported',
      fallbackTitle: 'Poem'
    })
    expect(doc.format).toBe('plain')
    expect(doc.title).toBe('Poem')
    expect(doc.lines).toHaveLength(3)
    expect(doc.lines[0]?.timeMs).toBeNull()
  })
})

describe('Playback sync engine', () => {
  it('resolves intro, active cue progress, instrumental break, offset, seek, and outro', () => {
    const doc = parseLrcContent(SAMPLE_LRC, { trackId: 'sync:1', source: 'imported' })

    // offsetMs is +500 so pos 4000 -> effective 4500 (still before 5500 intro)
    const intro = resolveActiveLyricFrame(doc, 4000)
    expect(intro.isBeforeStart).toBe(true)
    expect(intro.activeLine).toBeNull()
    expect(intro.nextLine?.text).toBe('First line at five and a half')

    // pos 5000 + offset 500 = 5500 (exact start of cue 0)
    const exactStart = resolveActiveLyricFrame(doc, 5000)
    expect(exactStart.activeIndex).toBe(0)
    expect(exactStart.activeLine?.text).toBe('First line at five and a half')
    expect(exactStart.lineProgress).toBeCloseTo(0, 3)

    // Mid cue (effective 8750 within [5500, 12000])
    const mid = resolveActiveLyricFrame(doc, 8250)
    expect(mid.activeIndex).toBe(0)
    expect(mid.lineProgress).toBeCloseTo(0.5, 2)

    // Instrumental break (empty text cue at 18250)
    const brk = resolveActiveLyricFrame(doc, 19000)
    expect(brk.isInstrumentalBreak).toBe(true)
    expect(brk.activeLine).toBeNull()
    expect(brk.previousLine?.text).toBe('Repeated chorus phrase')
    expect(brk.nextLine?.text).toBe('Repeated chorus phrase')

    // Backward seek back to first cue
    const rewound = resolveActiveLyricFrame(doc, 6000)
    expect(rewound.activeIndex).toBe(0)

    // After duration end
    const outro = resolveActiveLyricFrame(doc, 41000)
    expect(outro.isAfterEnd).toBe(true)
  })

  it('derives playback position from monotonic anchor and clamps at duration', () => {
    const pos = computePlaybackPositionMs(
      {
        status: 'playing',
        source: 'preview-clock',
        track: null,
        positionMs: 10000,
        durationMs: 25000,
        volume: 1,
        updatedAtMs: 1000
      },
      9000
    )
    expect(pos).toBe(18000)

    const clamped = computePlaybackPositionMs(
      {
        status: 'playing',
        source: 'preview-clock',
        track: null,
        positionMs: 24000,
        durationMs: 25000,
        volume: 1,
        updatedAtMs: 1000
      },
      10000
    )
    expect(clamped).toBe(25000)
    expect(formatTimestampMs(125900)).toBe('02:05')
  })
})
