import { mkdirSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { MIGRATIONS } from './migrations'

export interface OpenDatabaseResult {
  db: DatabaseSync
  schemaVersion: number
}

export function openDatabase(dbPath: string): OpenDatabaseResult {
  mkdirSync(dirname(dbPath), { recursive: true })
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA foreign_keys = ON;')
  db.exec('PRAGMA busy_timeout = 5000;')
  db.exec('PRAGMA journal_mode = WAL;')
  db.exec('PRAGMA synchronous = FULL;')
  db.exec('PRAGMA wal_autocheckpoint = 200;')
  db.exec('PRAGMA temp_store = MEMORY;')

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `)

  const appliedRows = db.prepare('SELECT version FROM schema_migrations ORDER BY version').all() as Array<{
    version: number
  }>
  const applied = new Set(appliedRows.map((row) => Number(row.version)))
  let schemaVersion = Math.max(0, ...applied)

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue
    db.exec('BEGIN IMMEDIATE;')
    try {
      db.exec(migration.sql)
      db.prepare('INSERT INTO schema_migrations(version, name, applied_at) VALUES (?, ?, ?)').run(
        migration.version,
        migration.name,
        new Date().toISOString()
      )
      db.exec('COMMIT;')
      schemaVersion = Math.max(schemaVersion, migration.version)
    } catch (error) {
      db.exec('ROLLBACK;')
      db.close()
      throw error
    }
  }

  return { db, schemaVersion }
}

export function backupDatabaseFile(db: DatabaseSync, backupPath: string): void {
  if (existsSync(backupPath)) throw new Error('备份目标文件已存在')
  const escaped = backupPath.replace(/'/g, "''")
  db.exec('PRAGMA wal_checkpoint(PASSIVE);')
  db.exec(`VACUUM INTO '${escaped}'`)
}
