import { describe, expect, it } from 'vitest'
import {
  buildLocalTrackId,
  parseByteRangeHeader,
  parseTrackMetadataFromFilename,
  resolveLocalAudioFormat
} from '../src/main/audio/media-utils'
import {
  computeAudioFeaturesFromBuffers,
  createBeatTrackerState
} from '@renderer/integrations/local/audio-features'

describe('Local audio media utilities', () => {
  it('recognizes all five supported audio formats and rejects others', () => {
    expect(resolveLocalAudioFormat('C:/Music/song.mp3')?.format).toBe('mp3')
    expect(resolveLocalAudioFormat('C:/Music/song.FLAC')?.format).toBe('flac')
    expect(resolveLocalAudioFormat('C:/Music/song.wav')?.format).toBe('wav')
    expect(resolveLocalAudioFormat('C:/Music/song.m4a')?.format).toBe('m4a')
    expect(resolveLocalAudioFormat('C:/Music/song.ogg')?.format).toBe('ogg')
    expect(resolveLocalAudioFormat('C:/Music/song.exe')).toBeNull()
    expect(resolveLocalAudioFormat('C:/Music/song.lrc')).toBeNull()
  })

  it('builds deterministic local track IDs and parses clean filename metadata', () => {
    const idA = buildLocalTrackId('C:\\Music\\Night.mp3')
    const idB = buildLocalTrackId('C:\\Music\\Night.mp3')
    expect(idA).toBe(idB)
    expect(idA.startsWith('local:')).toBe(true)

    expect(parseTrackMetadataFromFilename('C:/Music/Artist Name - Song - Part II.flac')).toEqual({
      title: 'Song - Part II',
      artists: ['Artist Name']
    })
    expect(parseTrackMetadataFromFilename('C:/Music/01 - Opening Theme.wav')).toEqual({
      title: 'Opening Theme',
      artists: []
    })
    expect(parseTrackMetadataFromFilename('C:/Music/Untitled.ogg')).toEqual({
      title: 'Untitled',
      artists: []
    })
  })

  it('parses HTTP Byte Range headers for instant seeking', () => {
    expect(parseByteRangeHeader(null, 1000)).toBeNull()
    expect(parseByteRangeHeader('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 })
    expect(parseByteRangeHeader('bytes=500-', 1000)).toEqual({ start: 500, end: 999 })
    expect(parseByteRangeHeader('bytes=-200', 1000)).toEqual({ start: 800, end: 999 })
    expect(parseByteRangeHeader('bytes=200-5000', 1000)).toEqual({ start: 200, end: 999 })
    expect(parseByteRangeHeader('bytes=1000-1200', 1000)).toBe('invalid')
    expect(parseByteRangeHeader('bytes=500-100', 1000)).toBe('invalid')
    expect(parseByteRangeHeader('bytes=abc-def', 1000)).toBe('invalid')
  })
})

describe('Web Audio DSP feature extraction', () => {
  it('computes bounded energy, spectral brightness, transient strength, and BPM estimate', () => {
    const tracker = createBeatTrackerState()

    // Silence baseline
    const silentTime = new Uint8Array(512).fill(128)
    const silentFreq = new Uint8Array(256).fill(0)
    const silent = computeAudioFeaturesFromBuffers(silentTime, silentFreq, 48000, tracker, 0)
    expect(silent.energy).toBe(0)
    expect(silent.brightness).toBe(0)
    expect(silent.transientStrength).toBe(0)
    expect(silent.bpm).toBeNull()

    // Loud bright synthetic pulse sequence at 500ms intervals (120 BPM)
    const loudTime = new Uint8Array(512)
    for (let i = 0; i < loudTime.length; i++) {
      loudTime[i] = i % 2 === 0 ? 220 : 36
    }
    const brightFreq = new Uint8Array(256)
    brightFreq.fill(200, 32, 96)

    let latest = silent
    for (let beat = 1; beat <= 6; beat++) {
      const t = beat * 500
      computeAudioFeaturesFromBuffers(silentTime, silentFreq, 48000, tracker, t - 100)
      latest = computeAudioFeaturesFromBuffers(loudTime, brightFreq, 48000, tracker, t)
    }

    expect(latest.energy).toBeGreaterThan(0.5)
    expect(latest.brightness).toBeGreaterThan(0.5)
    expect(latest.transientStrength).toBeGreaterThan(0.5)
    expect(latest.bpm).toBe(120)
  })

  it('detects sub/bass kick transients even when broadband RMS stays steady', () => {
    const tracker = createBeatTrackerState()
    const steadyTime = new Uint8Array(512)
    for (let i = 0; i < steadyTime.length; i++) {
      steadyTime[i] = i % 2 === 0 ? 156 : 100
    }
    const quietBassFreq = new Uint8Array(256).fill(15)
    const kickBassFreq = new Uint8Array(256).fill(15)
    kickBassFreq.fill(230, 0, 6)

    let latest = computeAudioFeaturesFromBuffers(steadyTime, quietBassFreq, 48000, tracker, 0)
    for (let beat = 1; beat <= 6; beat++) {
      const t = beat * 500
      computeAudioFeaturesFromBuffers(steadyTime, quietBassFreq, 48000, tracker, t - 120)
      latest = computeAudioFeaturesFromBuffers(steadyTime, kickBassFreq, 48000, tracker, t)
    }

    expect(latest.transientStrength).toBeGreaterThan(0.5)
    expect(latest.bpm).toBe(120)
  })
})
