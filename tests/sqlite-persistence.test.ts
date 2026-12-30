import { afterEach, describe, expect, it } from 'vitest'
import { MoodlyDatabase } from '../src/main/persistence/database'
import {
  LyricsCacheRepository,
  MoodOverrideRepository,
  PreferencesRepository,
  TrackRepository
} from '../src/main/persistence/repositories'
import { ingestLyricsContent } from '../src/main/lyrics/import-service'
import { parseLrcContent } from '@shared/index'

const databases: MoodlyDatabase[] = []

function createDb(): MoodlyDatabase {
  const db = new MoodlyDatabase(':memory:')
  databases.push(db)
  return db
}

afterEach(() => {
  while (databases.length > 0) {
    databases.pop()?.close()
  }
})

describe('SQLite persistence layer (node:sqlite)', () => {
  it('applies schema migrations idempotently', () => {
    const db = createDb()
    expect(db.getSchemaVersion()).toBe(1)
  })

  it('persists preferences safely and recovers from corrupted preference rows', () => {
    const db = createDb()
    const prefs = new PreferencesRepository(db)

    prefs.saveManualMood('dreamy')
    prefs.saveTypography({
      weight: 600,
      trackingOffsetEm: 0.04,
      scale: 1.15,
      useExperimentalFace: true,
      italic: true,
      ambienceEnabled: false,
      ambienceIntensity: 0.6,
      visualEffect: 'cartoon'
    })
    prefs.saveFloatingConfig({
      visible: true,
      opacity: 0.8,
      clickThrough: true,
      alwaysOnTop: true,
      scale: 1.05
    })
    prefs.saveActiveLyricsTrackId('lrc:abc123')

    const loaded = prefs.loadShellPreferences()
    expect(loaded.manualMood).toBe('dreamy')
    expect(loaded.typography.weight).toBe(600)
    expect(loaded.typography.ambienceIntensity).toBe(0.6)
    expect(loaded.typography.visualEffect).toBe('cartoon')
    expect(loaded.floating.opacity).toBe(0.8)
    expect(loaded.activeLyricsTrackId).toBe('lrc:abc123')

    // Inject corrupted mood row and verify safe fallback
    prefs.setJson('shell.manualMood', 'invalid-mood')
    expect(prefs.loadShellPreferences().manualMood).toBeNull()
  })

  it('caches imported lyrics, updates timing offsets, and purges expired provider entries', () => {
    const db = createDb()
    const cache = new LyricsCacheRepository(db)

    const { document, summary } = ingestLyricsContent(cache, {
      content: '[00:01.00]Hello night\n[00:05.00]Stay awhile',
      title: 'Night Piece',
      artist: 'Composer',
      source: 'imported'
    })

    expect(summary.format).toBe('lrc')
    expect(summary.lineCount).toBe(2)

    // Re-ingesting identical content yields deterministic ID (no duplicate rows)
    const second = ingestLyricsContent(cache, {
      content: '[00:01.00]Hello night\n[00:05.00]Stay awhile',
      title: 'Night Piece',
      artist: 'Composer',
      source: 'imported'
    })
    expect(second.document.trackId).toBe(document.trackId)

    const updated = cache.updateOffset(document.trackId, -750)
    expect(updated?.offsetMs).toBe(-750)

    // Save an expired licensed-provider entry
    const expiredDoc = parseLrcContent('[00:01.00]Temp', {
      trackId: 'prov:expired',
      source: 'licensed-provider',
      cachedAtMs: 1000,
      expiresAtMs: 2000
    })
    cache.saveDocument(expiredDoc, '[00:01.00]Temp')

    const summaries = cache.listSummaries(5000)
    expect(summaries).toHaveLength(1)
    expect(summaries[0]?.trackId).toBe(document.trackId)
    expect(cache.getDocument('prov:expired', 5000)).toBeNull()

    expect(cache.deleteDocument(document.trackId)).toBe(true)
    expect(cache.listSummaries(5000)).toHaveLength(0)
  })

  it('stores and clears per-track manual mood overrides', () => {
    const db = createDb()
    const overrides = new MoodOverrideRepository(db)

    overrides.setTrackMoodOverride('track:1', 'intense')
    expect(overrides.getTrackMoodOverride('track:1')).toBe('intense')
    overrides.clearTrackMoodOverride('track:1')
    expect(overrides.getTrackMoodOverride('track:1')).toBeNull()
  })

  it('persists local tracks, updates durations, and reports linked lyrics without exposing paths in summary', () => {
    const db = createDb()
    const tracks = new TrackRepository(db)
    const cache = new LyricsCacheRepository(db)

    tracks.upsertLocalTrack({
      id: 'local:testtrack001',
      title: 'Midnight Drift',
      artists: ['Studio Demo'],
      album: null,
      durationMs: 0,
      localPath: 'C:/Music/Studio Demo - Midnight Drift.flac',
      localFormat: 'flac'
    })
    expect(tracks.updateDuration('local:testtrack001', 184000)).toBe(true)

    const doc = parseLrcContent('[00:01.00]Drifting', {
      trackId: 'local:testtrack001',
      source: 'local-file'
    })
    cache.saveDocument(doc, '[00:01.00]Drifting')

    const recent = tracks.listRecentLocalTracks()
    expect(recent).toHaveLength(1)
    expect(recent[0]?.durationMs).toBe(184000)
    expect(recent[0]?.hasLyrics).toBe(true)
    expect('localPath' in (recent[0] ?? {})).toBe(false)

    expect(tracks.getLocalTrackRecord('local:testtrack001')?.localPath).toBe(
      'C:/Music/Studio Demo - Midnight Drift.flac'
    )
    expect(tracks.removeLocalTrack('local:testtrack001')).toBe(true)
    expect(tracks.listRecentLocalTracks()).toHaveLength(0)
  })
})
