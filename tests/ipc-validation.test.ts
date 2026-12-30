import { describe, expect, it } from 'vitest'
import {
  IpcValidationError,
  validateAudioFeatureSnapshot,
  validateAutoMoodCandidatePayload,
  validateFloatingConfigPatch,
  validateLocalDurationPayload,
  validateLocalPlaybackSyncPayload,
  validateLyricsImportText,
  validateLyricsOffsetPayload,
  validateMoodId,
  validateNullableMoodId,
  validatePlaybackControlPayload,
  validateSetModeOpenPayload,
  validateSpotifyConfigInput,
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
        italic: false,
        ambienceEnabled: false,
        ambienceIntensity: 0.65,
        visualEffect: 'gamer'
      })
    ).toEqual({
      weight: 640,
      trackingOffsetEm: 0.04,
      scale: 1.15,
      useExperimentalFace: true,
      italic: false,
      ambienceEnabled: false,
      ambienceIntensity: 0.65,
      visualEffect: 'gamer'
    })
    expect(() => validateTypographyPatch({ ambienceIntensity: 0.1 })).toThrow(IpcValidationError)
    expect(() => validateTypographyPatch({ ambienceIntensity: 1.5 })).toThrow(IpcValidationError)
    expect(validateTypographyPatch({ visualEffect: 'cartoon' })).toEqual({
      visualEffect: 'cartoon'
    })
    expect(() => validateTypographyPatch({ visualEffect: 'retro' })).toThrow(IpcValidationError)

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
    expect(validatePlaybackControlPayload({ action: 'volume', volume: 0.65 })).toEqual({
      action: 'volume',
      volume: 0.65
    })
    expect(() => validatePlaybackControlPayload({ action: 'volume', volume: 1.5 })).toThrow(
      IpcValidationError
    )
  })

  it('validates Stage 3 local playback sync, duration, and audio feature snapshots', () => {
    expect(
      validateLocalPlaybackSyncPayload({
        trackId: 'local:abcdef0123456789',
        status: 'playing',
        positionMs: 1200.4,
        durationMs: 180000,
        volume: 0.8
      })
    ).toEqual({
      trackId: 'local:abcdef0123456789',
      status: 'playing',
      positionMs: 1200,
      durationMs: 180000,
      volume: 0.8
    })
    expect(() =>
      validateLocalPlaybackSyncPayload({
        trackId: 'local:1',
        status: 'hacked',
        positionMs: 0,
        durationMs: 1000,
        volume: 1
      })
    ).toThrow(IpcValidationError)

    expect(validateLocalDurationPayload({ trackId: 'local:1', durationMs: 99999.2 })).toEqual({
      trackId: 'local:1',
      durationMs: 99999
    })

    expect(
      validateAudioFeatureSnapshot({
        energy: 0.5,
        valence: 0.6,
        bpm: 122.4,
        brightness: 0.4,
        transientStrength: 0.3,
        capturedAtMs: 123456
      }).bpm
    ).toBe(122)
    expect(() =>
      validateAudioFeatureSnapshot({
        energy: 2,
        valence: 0.5,
        bpm: null,
        brightness: 0.4,
        transientStrength: 0.3,
        capturedAtMs: 123456
      })
    ).toThrow(IpcValidationError)

    expect(
      validateSpotifyConfigInput({
        clientId: '0123456789abcdef0123456789abcdef',
        redirectPort: 43817
      })
    ).toEqual({
      clientId: '0123456789abcdef0123456789abcdef',
      redirectPort: 43817
    })
    expect(() => validateSpotifyConfigInput({ clientId: 'short' })).toThrow(IpcValidationError)
    expect(() =>
      validateSpotifyConfigInput({ clientId: '0123456789abcdef0123456789abcdef', redirectPort: 80 })
    ).toThrow(IpcValidationError)

    expect(validateAutoMoodCandidatePayload({ moodId: 'dreamy', confidence: 0.82 })).toEqual({
      moodId: 'dreamy',
      confidence: 0.82
    })
    expect(() => validateAutoMoodCandidatePayload({ moodId: 'dreamy', confidence: 1.4 })).toThrow(
      IpcValidationError
    )
  })
})
