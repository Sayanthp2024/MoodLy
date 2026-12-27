import { describe, expect, it } from 'vitest'
import {
  IpcValidationError,
  validateFloatingConfigPatch,
  validateLyricsImportText,
  validateLyricsOffsetPayload,
  validateMoodId,
  validateNullableMoodId,
  validatePlaybackControlPayload,
  validateSetModeOpenPayload,
  validateTrackId,
  validateTypographyPatch,
  validateWindowActionPayload
} from '@shared/index'

describe('IPC runtime validation schemas', () => {
  it('accepts valid canonical mood identifiers and rejects unknown strings', () => {
    expect(validateMoodId('romantic')).toBe('romantic')
    expect(validateMoodId('intense')).toBe('intense')
    expect(validateNullableMoodId(null)).toBeNull()
    expect(() => validateMoodId('nostalgic')).toThrow(IpcValidationError)
    expect(() => validateMoodId(42)).toThrow(IpcValidationError)
  })

  it('validates typography patch keys and numeric bounds', () => {
    expect(
      validateTypographyPatch({
        weight: 640.4,
        trackingOffsetEm: 0.04,
        scale: 1.15,
        useExperimentalFace: true,
        italic: false
      })
    ).toEqual({
      weight: 640,
      trackingOffsetEm: 0.04,
      scale: 1.15,
      useExperimentalFace: true,
      italic: false
    })

    expect(() => validateTypographyPatch({ weight: 950 })).toThrow(IpcValidationError)
    expect(() => validateTypographyPatch({ scale: 3 })).toThrow(IpcValidationError)
    expect(() => validateTypographyPatch({ injected: true })).toThrow(IpcValidationError)
    expect(() => validateTypographyPatch(['not-an-object'])).toThrow(IpcValidationError)
    expect(() => validateTypographyPatch({ trackingOffsetEm: Number.NaN })).toThrow(IpcValidationError)
  })

  it('validates floating overlay patches strictly', () => {
    expect(
      validateFloatingConfigPatch({
        visible: true,
        opacity: 0.85,
        clickThrough: true,
        alwaysOnTop: true,
        scale: 1.1
      })
    ).toEqual({
      visible: true,
      opacity: 0.85,
      clickThrough: true,
      alwaysOnTop: true,
      scale: 1.1
    })

    expect(() => validateFloatingConfigPatch({ opacity: 0.1 })).toThrow(IpcValidationError)
    expect(() => validateFloatingConfigPatch({ extra: 1 })).toThrow(IpcValidationError)
  })

  it('validates window mode and action payloads', () => {
    expect(validateSetModeOpenPayload({ mode: 'floating', open: true })).toEqual({
      mode: 'floating',
      open: true
    })
    expect(() => validateSetModeOpenPayload({ mode: 'sidebar', open: true })).toThrow(
      IpcValidationError
    )
    expect(validateWindowActionPayload({ mode: 'player', action: 'toggle-maximize' })).toEqual({
      mode: 'player',
      action: 'toggle-maximize'
    })
    expect(() => validateWindowActionPayload({ mode: 'player', action: 'eval' })).toThrow(
      IpcValidationError
    )
  })

  it('validates Stage 2 lyrics and playback control payloads', () => {
    expect(validateTrackId('lrc:abcd1234')).toBe('lrc:abcd1234')
    expect(() => validateTrackId('')).toThrow(IpcValidationError)
    expect(() => validateTrackId('bad\u0000id')).toThrow(IpcValidationError)

    expect(
      validateLyricsImportText({ content: '[00:01.00]Hi', title: 'Track', source: 'imported' })
    ).toEqual({
      content: '[00:01.00]Hi',
      title: 'Track',
      source: 'imported'
    })
    expect(() => validateLyricsImportText({ content: '   ' })).toThrow(IpcValidationError)

    expect(validateLyricsOffsetPayload({ trackId: 'lrc:1', offsetMs: 250.4 })).toEqual({
      trackId: 'lrc:1',
      offsetMs: 250
    })
    expect(() => validateLyricsOffsetPayload({ trackId: 'lrc:1', offsetMs: 60000 })).toThrow(
      IpcValidationError
    )

    expect(validatePlaybackControlPayload({ action: 'play' })).toEqual({ action: 'play' })
    expect(validatePlaybackControlPayload({ action: 'seek', positionMs: 12345.6 })).toEqual({
      action: 'seek',
      positionMs: 12346
    })
    expect(() => validatePlaybackControlPayload({ action: 'play', positionMs: 500 })).toThrow(
      IpcValidationError
    )
  })
})
