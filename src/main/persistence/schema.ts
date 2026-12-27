import type { DatabaseSync } from 'node:sqlite'

export interface Migration {
  readonly version: number
  readonly name: string
  readonly sql: string
}

export const MIGRATIONS: readonly Migration[] = Object.freeze([
  {
    version: 1,
    name: 'initial-moodly-schema',
    sql: `
      CREATE TABLE IF NOT EXISTS user_preferences (
        key TEXT PRIMARY KEY NOT NULL,
        value_json TEXT NOT NULL,
        updated_at_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tracks (
        id TEXT PRIMARY KEY NOT NULL,
        source TEXT NOT NULL CHECK (source IN ('spotify', 'local')),
        title TEXT NOT NULL,
        artists_json TEXT NOT NULL,
        album TEXT,
        duration_ms INTEGER NOT NULL,
        artwork_url TEXT,
        local_path TEXT,
        local_format TEXT CHECK (local_format IS NULL OR local_format IN ('mp3', 'flac', 'wav', 'm4a', 'ogg')),
        external_uri TEXT,
        updated_at_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS lyrics_cache (
        track_id TEXT PRIMARY KEY NOT NULL,
        title TEXT,
        artist TEXT,
        album TEXT,
        format TEXT NOT NULL CHECK (format IN ('lrc', 'plain')),
        source TEXT NOT NULL CHECK (source IN ('local-file', 'imported', 'licensed-provider')),
        language TEXT,
        attribution TEXT,
        raw_content TEXT NOT NULL,
        lines_json TEXT NOT NULL,
        offset_ms INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER,
        cached_at_ms INTEGER NOT NULL,
        expires_at_ms INTEGER
      );

      CREATE INDEX IF NOT EXISTS idx_lyrics_cache_cached_at
        ON lyrics_cache (cached_at_ms DESC);

      CREATE TABLE IF NOT EXISTS mood_overrides (
        track_id TEXT PRIMARY KEY NOT NULL,
        mood_id TEXT NOT NULL CHECK (mood_id IN ('romantic', 'melancholic', 'energetic', 'happy', 'dreamy', 'intense')),
        updated_at_ms INTEGER NOT NULL
      );
    `
  }
])

export function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      applied_at_ms INTEGER NOT NULL
    );
  `)

  const existingRows = db.prepare('SELECT version FROM schema_migrations').all() as Array<{
    version: number
  }>
  const applied = new Set(existingRows.map((row) => row.version))
  const insertMigration = db.prepare(
    'INSERT INTO schema_migrations (version, name, applied_at_ms) VALUES (?, ?, ?)'
  )

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) {
      continue
    }
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(migration.sql)
      insertMigration.run(migration.version, migration.name, Date.now())
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}
