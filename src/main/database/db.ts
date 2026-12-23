import { app } from 'electron'
import Database from 'better-sqlite3'
import { join } from 'node:path'

/**
 * Append-only list. Never edit an existing entry once released:
 * add a new one so every installed copy upgrades the same way.
 */
const MIGRATIONS: string[] = [
  /* v1 */ `
  CREATE TABLE downloads (
    id              TEXT PRIMARY KEY,
    url             TEXT NOT NULL,
    title           TEXT NOT NULL,
    thumbnail       TEXT,
    uploader        TEXT,
    status          TEXT NOT NULL,
    selection_json  TEXT NOT NULL,
    selection_label TEXT NOT NULL,
    output_dir      TEXT NOT NULL,
    output_path     TEXT,
    total_bytes     INTEGER,
    downloaded_bytes INTEGER NOT NULL DEFAULT 0,
    speed           REAL NOT NULL DEFAULT 0,
    eta             INTEGER,
    progress        REAL NOT NULL DEFAULT 0,
    error_message   TEXT,
    created_at      INTEGER NOT NULL,
    updated_at      INTEGER NOT NULL
  );
  CREATE INDEX idx_downloads_status ON downloads(status);

  CREATE TABLE library_items (
    id          TEXT PRIMARY KEY,
    download_id TEXT,
    path        TEXT NOT NULL UNIQUE,
    title       TEXT NOT NULL,
    size_bytes  INTEGER NOT NULL,
    added_at    INTEGER NOT NULL
  );

  CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `
]

let db: Database.Database | null = null

export function openDb(): Database.Database {
  if (db) return db
  db = new Database(join(app.getPath('userData'), 'mediadock.db'))
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  migrate(db)
  return db
}

export function getDb(): Database.Database {
  if (!db) throw new Error('Database not opened')
  return db
}

export function closeDb(): void {
  db?.close()
  db = null
}

function migrate(d: Database.Database): void {
  const current = d.pragma('user_version', { simple: true }) as number
  for (let v = current; v < MIGRATIONS.length; v++) {
    d.transaction(() => {
      d.exec(MIGRATIONS[v])
      d.pragma(`user_version = ${v + 1}`)
    })()
  }
}
