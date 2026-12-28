import type {
  CachedLyricsSummary,
  FloatingOverlayConfig,
  LocalAudioFormat,
  LocalTrackSummary,
  LyricLine,
  LyricsDocument,
  MoodId,
  TypographyOverrides
} from '@shared/index'
import {
  validateFloatingConfigPatch,
  validateNullableMoodId,
  validateTypographyPatch
} from '@shared/index'
import type { MoodlyDatabase } from './database'

export interface PersistedShellPreferences {
  readonly manualMood: MoodId | null
  readonly typography: Partial<TypographyOverrides>
  readonly floating: Partial<Omit<FloatingOverlayConfig, 'visible'>>
  readonly activeLyricsTrackId: string | null
}

const PREF_KEYS = Object.freeze({
  MANUAL_MOOD: 'shell.manualMood',
  TYPOGRAPHY: 'shell.typography',
  FLOATING: 'shell.floating',
  ACTIVE_LYRICS_TRACK_ID: 'lyrics.activeTrackId'
})

interface LyricsCacheRow {
  track_id: string
  title: string | null
  artist: string | null
  album: string | null
  format: 'lrc' | 'plain'
  source: 'local-file' | 'imported' | 'licensed-provider'
  language: string | null
  attribution: string | null
  raw_content: string
  lines_json: string
  offset_ms: number
  duration_ms: number | null
  cached_at_ms: number
  expires_at_ms: number | null
}

interface LyricsSummaryRow {
  track_id: string
  title: string | null
  artist: string | null
  format: 'lrc' | 'plain'
  source: 'local-file' | 'imported' | 'licensed-provider'
  lines_json: string
  offset_ms: number
  duration_ms: number | null
  attribution: string | null
  cached_at_ms: number
  expires_at_ms: number | null
}

function safeParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export class PreferencesRepository {
  constructor(private readonly db: MoodlyDatabase) {}

  setJson(key: string, value: unknown): void {
    this.db.connection
      .prepare(
        `
        INSERT INTO user_preferences (key, value_json, updated_at_ms)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          value_json = excluded.value_json,
          updated_at_ms = excluded.updated_at_ms
        `
      )
      .run(key, JSON.stringify(value), Date.now())
  }

  getJson<T>(key: string): T | null {
    const row = this.db.connection
      .prepare('SELECT value_json FROM user_preferences WHERE key = ?')
      .get(key) as { value_json: string } | undefined
    if (!row) {
      return null
    }
    return safeParseJson<T>(row.value_json)
  }

  saveManualMood(moodId: MoodId | null): void {
    this.setJson(PREF_KEYS.MANUAL_MOOD, moodId)
  }

  saveTypography(overrides: TypographyOverrides): void {
    this.setJson(PREF_KEYS.TYPOGRAPHY, overrides)
  }

  saveFloatingConfig(config: FloatingOverlayConfig): void {
    // Persist user overlay preferences without forcing auto-open visibility on launch.
    const { opacity, clickThrough, alwaysOnTop, scale } = config
    this.setJson(PREF_KEYS.FLOATING, { opacity, clickThrough, alwaysOnTop, scale })
  }

  saveActiveLyricsTrackId(trackId: string | null): void {
    this.setJson(PREF_KEYS.ACTIVE_LYRICS_TRACK_ID, trackId)
  }

  loadShellPreferences(): PersistedShellPreferences {
    let manualMood: MoodId | null = null
    const rawMood = this.getJson<unknown>(PREF_KEYS.MANUAL_MOOD)
    if (rawMood !== null) {
      try {
        manualMood = validateNullableMoodId(rawMood)
      } catch {
        manualMood = null
      }
    }

    let typography: Partial<TypographyOverrides> = {}
    const rawTypography = this.getJson<unknown>(PREF_KEYS.TYPOGRAPHY)
    if (rawTypography !== null) {
      try {
        typography = validateTypographyPatch(rawTypography)
      } catch {
        typography = {}
      }
    }

    let floating: Partial<Omit<FloatingOverlayConfig, 'visible'>> = {}
    const rawFloating = this.getJson<unknown>(PREF_KEYS.FLOATING)
    if (rawFloating !== null) {
      try {
        const validated = validateFloatingConfigPatch(rawFloating)
        const { visible: _ignored, ...rest } = validated
        floating = rest
      } catch {
        floating = {}
      }
    }

    const rawTrackId = this.getJson<unknown>(PREF_KEYS.ACTIVE_LYRICS_TRACK_ID)
    const activeLyricsTrackId = typeof rawTrackId === 'string' && rawTrackId.length > 0 ? rawTrackId : null

    return { manualMood, typography, floating, activeLyricsTrackId }
  }
}

export class LyricsCacheRepository {
  constructor(private readonly db: MoodlyDatabase) {}

  saveDocument(doc: LyricsDocument, rawContent: string): CachedLyricsSummary {
    const cachedAtMs = doc.cachedAtMs ?? Date.now()

    this.db.connection
      .prepare(
        `
        INSERT INTO lyrics_cache (
          track_id, title, artist, album, format, source, language, attribution,
          raw_content, lines_json, offset_ms, duration_ms, cached_at_ms, expires_at_ms
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(track_id) DO UPDATE SET
          title = excluded.title,
          artist = excluded.artist,
          album = excluded.album,
          format = excluded.format,
          source = excluded.source,
          language = excluded.language,
          attribution = excluded.attribution,
          raw_content = excluded.raw_content,
          lines_json = excluded.lines_json,
          offset_ms = excluded.offset_ms,
          duration_ms = excluded.duration_ms,
          cached_at_ms = excluded.cached_at_ms,
          expires_at_ms = excluded.expires_at_ms
        `
      )
      .run(
        doc.trackId,
        doc.title,
        doc.artist,
        doc.album,
        doc.format,
        doc.source,
        doc.language,
        doc.attribution,
        rawContent,
        JSON.stringify(doc.lines),
        doc.offsetMs,
        doc.durationMs,
        cachedAtMs,
        doc.expiresAtMs
      )

    return {
      trackId: doc.trackId,
      title: doc.title,
      artist: doc.artist,
      format: doc.format,
      source: doc.source,
      lineCount: doc.lines.length,
      offsetMs: doc.offsetMs,
      durationMs: doc.durationMs,
      attribution: doc.attribution,
      cachedAtMs,
      expiresAtMs: doc.expiresAtMs
    }
  }

  getDocument(trackId: string, nowMs: number = Date.now()): LyricsDocument | null {
    const row = this.db.connection
      .prepare(
        `
        SELECT track_id, title, artist, album, format, source, language, attribution,
               raw_content, lines_json, offset_ms, duration_ms, cached_at_ms, expires_at_ms
        FROM lyrics_cache
        WHERE track_id = ?
        `
      )
      .get(trackId) as LyricsCacheRow | undefined

    if (!row) {
      return null
    }

    if (row.expires_at_ms !== null && row.expires_at_ms < nowMs) {
      this.deleteDocument(trackId)
      return null
    }

    const lines = safeParseJson<LyricLine[]>(row.lines_json) ?? []
    return {
      trackId: row.track_id,
      title: row.title,
      artist: row.artist,
      album: row.album,
      format: row.format,
      source: row.source,
      language: row.language,
      lines,
      offsetMs: row.offset_ms,
      durationMs: row.duration_ms,
      attribution: row.attribution,
      cachedAtMs: row.cached_at_ms,
      expiresAtMs: row.expires_at_ms
    }
  }

  listSummaries(nowMs: number = Date.now()): CachedLyricsSummary[] {
    // Purge expired licensed-provider entries before returning the cache index.
    this.db.connection
      .prepare('DELETE FROM lyrics_cache WHERE expires_at_ms IS NOT NULL AND expires_at_ms < ?')
      .run(nowMs)

    const rows = this.db.connection
      .prepare(
        `
        SELECT track_id, title, artist, format, source, lines_json,
               offset_ms, duration_ms, attribution, cached_at_ms, expires_at_ms
        FROM lyrics_cache
        ORDER BY cached_at_ms DESC
        LIMIT 100
        `
      )
      .all() as unknown as LyricsSummaryRow[]

    return rows.map((row) => {
      const parsedLines = safeParseJson<unknown[]>(row.lines_json)
      return {
        trackId: row.track_id,
        title: row.title,
        artist: row.artist,
        format: row.format,
        source: row.source,
        lineCount: Array.isArray(parsedLines) ? parsedLines.length : 0,
        offsetMs: row.offset_ms,
        durationMs: row.duration_ms,
        attribution: row.attribution,
        cachedAtMs: row.cached_at_ms,
        expiresAtMs: row.expires_at_ms
      }
    })
  }

  updateOffset(trackId: string, offsetMs: number): LyricsDocument | null {
    const clamped = Math.max(-30000, Math.min(30000, Math.round(offsetMs)))
    const result = this.db.connection
      .prepare('UPDATE lyrics_cache SET offset_ms = ? WHERE track_id = ?')
      .run(clamped, trackId)
    if (result.changes === 0) {
      return null
    }
    return this.getDocument(trackId)
  }

  deleteDocument(trackId: string): boolean {
    const result = this.db.connection
      .prepare('DELETE FROM lyrics_cache WHERE track_id = ?')
      .run(trackId)
    return result.changes > 0
  }
}

export class MoodOverrideRepository {
  constructor(private readonly db: MoodlyDatabase) {}

  setTrackMoodOverride(trackId: string, moodId: MoodId): void {
    this.db.connection
      .prepare(
        `
        INSERT INTO mood_overrides (track_id, mood_id, updated_at_ms)
        VALUES (?, ?, ?)
        ON CONFLICT(track_id) DO UPDATE SET
          mood_id = excluded.mood_id,
          updated_at_ms = excluded.updated_at_ms
        `
      )
      .run(trackId, moodId, Date.now())
  }

  getTrackMoodOverride(trackId: string): MoodId | null {
    const row = this.db.connection
      .prepare('SELECT mood_id FROM mood_overrides WHERE track_id = ?')
      .get(trackId) as { mood_id: MoodId } | undefined
    return row?.mood_id ?? null
  }

  clearTrackMoodOverride(trackId: string): void {
    this.db.connection.prepare('DELETE FROM mood_overrides WHERE track_id = ?').run(trackId)
  }
}

interface LocalTrackRow {
  id: string
  title: string
  artists_json: string
  album: string | null
  duration_ms: number
  local_path: string
  local_format: LocalAudioFormat
  updated_at_ms: number
  has_lyrics: number
}

export interface PersistedLocalTrackRecord {
  readonly id: string
  readonly title: string
  readonly artists: readonly string[]
  readonly album: string | null
  readonly durationMs: number
  readonly localPath: string
  readonly localFormat: LocalAudioFormat
  readonly updatedAtMs: number
}

export class TrackRepository {
  constructor(private readonly db: MoodlyDatabase) {}

  upsertLocalTrack(record: {
    readonly id: string
    readonly title: string
    readonly artists: readonly string[]
    readonly album: string | null
    readonly durationMs: number
    readonly localPath: string
    readonly localFormat: LocalAudioFormat
  }): void {
    this.db.connection
      .prepare(
        `
        INSERT INTO tracks (
          id, source, title, artists_json, album, duration_ms,
          artwork_url, local_path, local_format, external_uri, updated_at_ms
        )
        VALUES (?, 'local', ?, ?, ?, ?, NULL, ?, ?, NULL, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          artists_json = excluded.artists_json,
          album = excluded.album,
          duration_ms = CASE WHEN excluded.duration_ms > 0 THEN excluded.duration_ms ELSE tracks.duration_ms END,
          local_path = excluded.local_path,
          local_format = excluded.local_format,
          updated_at_ms = excluded.updated_at_ms
        `
      )
      .run(
        record.id,
        record.title,
        JSON.stringify(record.artists),
        record.album,
        Math.max(0, Math.round(record.durationMs)),
        record.localPath,
        record.localFormat,
        Date.now()
      )
  }

  getLocalTrackRecord(trackId: string): PersistedLocalTrackRecord | null {
    const row = this.db.connection
      .prepare(
        `
        SELECT id, title, artists_json, album, duration_ms, local_path, local_format, updated_at_ms, 0 AS has_lyrics
        FROM tracks
        WHERE id = ? AND source = 'local' AND local_path IS NOT NULL AND local_format IS NOT NULL
        `
      )
      .get(trackId) as LocalTrackRow | undefined

    if (!row) {
      return null
    }
    const parsedArtists = safeParseJson<unknown[]>(row.artists_json)
    const artists = Array.isArray(parsedArtists)
      ? parsedArtists.filter((item): item is string => typeof item === 'string')
      : []
    return {
      id: row.id,
      title: row.title,
      artists,
      album: row.album,
      durationMs: row.duration_ms,
      localPath: row.local_path,
      localFormat: row.local_format,
      updatedAtMs: row.updated_at_ms
    }
  }

  listRecentLocalTracks(): LocalTrackSummary[] {
    const rows = this.db.connection
      .prepare(
        `
        SELECT t.id, t.title, t.artists_json, t.album, t.duration_ms,
               t.local_path, t.local_format, t.updated_at_ms,
               CASE WHEN l.track_id IS NOT NULL THEN 1 ELSE 0 END AS has_lyrics
        FROM tracks t
        LEFT JOIN lyrics_cache l ON l.track_id = t.id
        WHERE t.source = 'local' AND t.local_format IS NOT NULL
        ORDER BY t.updated_at_ms DESC
        LIMIT 50
        `
      )
      .all() as unknown as LocalTrackRow[]

    return rows.map((row) => {
      const parsedArtists = safeParseJson<unknown[]>(row.artists_json)
      const artists = Array.isArray(parsedArtists)
        ? parsedArtists.filter((item): item is string => typeof item === 'string')
        : []
      return {
        id: row.id,
        title: row.title,
        artists,
        album: row.album,
        durationMs: row.duration_ms,
        localFormat: row.local_format,
        updatedAtMs: row.updated_at_ms,
        hasLyrics: row.has_lyrics === 1
      }
    })
  }

  updateDuration(trackId: string, durationMs: number): boolean {
    const result = this.db.connection
      .prepare(
        "UPDATE tracks SET duration_ms = ?, updated_at_ms = ? WHERE id = ? AND source = 'local'"
      )
      .run(Math.max(0, Math.round(durationMs)), Date.now(), trackId)
    return result.changes > 0
  }

  removeLocalTrack(trackId: string): boolean {
    const result = this.db.connection
      .prepare("DELETE FROM tracks WHERE id = ? AND source = 'local'")
      .run(trackId)
    return result.changes > 0
  }
}
