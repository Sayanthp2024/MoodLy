import { app } from 'electron'
import { join } from 'node:path'
import { MoodlyDatabase } from './database'
import {
  LyricsCacheRepository,
  MoodOverrideRepository,
  PreferencesRepository,
  TrackRepository
} from './repositories'

export { MoodlyDatabase } from './database'
export {
  LyricsCacheRepository,
  MoodOverrideRepository,
  PreferencesRepository,
  TrackRepository
} from './repositories'

export interface PersistenceContext {
  readonly db: MoodlyDatabase
  readonly preferences: PreferencesRepository
  readonly lyricsCache: LyricsCacheRepository
  readonly moodOverrides: MoodOverrideRepository
  readonly tracks: TrackRepository
  close(): void
}

export function initializePersistence(customDbPath?: string): PersistenceContext {
  const dbPath = customDbPath ?? join(app.getPath('userData'), 'moodly.sqlite')
  const db = new MoodlyDatabase(dbPath)
  const preferences = new PreferencesRepository(db)
  const lyricsCache = new LyricsCacheRepository(db)
  const moodOverrides = new MoodOverrideRepository(db)
  const tracks = new TrackRepository(db)

  return {
    db,
    preferences,
    lyricsCache,
    moodOverrides,
    tracks,
    close: () => db.close()
  }
}
