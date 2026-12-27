import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { runMigrations } from './schema'

/**
 * Lightweight SQLite wrapper backed by Node's built-in `node:sqlite` (`DatabaseSync`).
 * Chosen for Windows-first zero-native-compilation reliability:
 * Electron 45 (Node 24.24) and Host Node 22.17 both ship `node:sqlite` natively.
 */
export class MoodlyDatabase {
  readonly connection: DatabaseSync
  readonly dbPath: string
  private closed = false

  constructor(dbPath: string) {
    this.dbPath = dbPath
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true })
    }

    this.connection = new DatabaseSync(dbPath)
    if (dbPath !== ':memory:') {
      this.connection.exec('PRAGMA journal_mode = WAL;')
    }
    this.connection.exec('PRAGMA foreign_keys = ON;')
    this.connection.exec('PRAGMA busy_timeout = 5000;')
    runMigrations(this.connection)
  }

  getSchemaVersion(): number {
    const row = this.connection
      .prepare('SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations')
      .get() as { version: number } | undefined
    return row?.version ?? 0
  }

  close(): void {
    if (!this.closed) {
      this.closed = true
      this.connection.close()
    }
  }
}
