import type Database from 'better-sqlite3';

export function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS chats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      my_name TEXT NOT NULL DEFAULT 'Erik',
      message_count INTEGER DEFAULT 0,
      media_count INTEGER DEFAULT 0,
      first_message_at TEXT,
      last_message_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      zip_filename TEXT
    );

    CREATE TABLE IF NOT EXISTS media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      original_filename TEXT NOT NULL,
      media_type TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER,
      file_path TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      sender TEXT,
      content TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      is_from_me INTEGER DEFAULT 0,
      media_id INTEGER REFERENCES media(id),
      is_system INTEGER DEFAULT 0,
      has_edited_marker INTEGER DEFAULT 0,
      is_starred INTEGER DEFAULT 0,
      starred_at TEXT,
      sort_order INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_messages_chat_sort ON messages(chat_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_messages_chat_content ON messages(chat_id, content);
    CREATE INDEX IF NOT EXISTS idx_media_chat ON media(chat_id);
    CREATE INDEX IF NOT EXISTS idx_messages_chat_timestamp ON messages(chat_id, timestamp);
  `);

  // Backward-compatible migration for existing databases.
  const columns = db.prepare('PRAGMA table_info(messages)').all() as Array<{ name: string }>;
  const hasIsStarred = columns.some((column) => column.name === 'is_starred');
  const hasStarredAt = columns.some((column) => column.name === 'starred_at');

  if (!hasIsStarred) {
    db.exec('ALTER TABLE messages ADD COLUMN is_starred INTEGER DEFAULT 0');
  }
  if (!hasStarredAt) {
    db.exec('ALTER TABLE messages ADD COLUMN starred_at TEXT');
  }

  db.exec('CREATE INDEX IF NOT EXISTS idx_messages_chat_starred ON messages(chat_id, is_starred, starred_at)');

  // Migration: pin support
  const chatColumns = db.prepare('PRAGMA table_info(chats)').all() as Array<{ name: string }>;
  if (!chatColumns.some((c) => c.name === 'is_pinned')) {
    db.exec('ALTER TABLE chats ADD COLUMN is_pinned INTEGER DEFAULT 0');
  }
  if (!chatColumns.some((c) => c.name === 'pinned_at')) {
    db.exec('ALTER TABLE chats ADD COLUMN pinned_at TEXT');
  }

  // Index for incremental merge deduplication
  db.exec('CREATE INDEX IF NOT EXISTS idx_messages_dedup ON messages(chat_id, timestamp, sender)');

  // Migration: dedup_hash column for efficient merge deduplication
  const msgCols = db.prepare('PRAGMA table_info(messages)').all() as Array<{ name: string }>;
  if (!msgCols.some((c) => c.name === 'dedup_hash')) {
    db.exec('ALTER TABLE messages ADD COLUMN dedup_hash TEXT');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_dedup_unique ON messages(chat_id, dedup_hash)');

  // FTS5 full-text search virtual table
  const ftsExists = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='messages_fts'"
  ).get();

  if (!ftsExists) {
    db.exec(`
      CREATE VIRTUAL TABLE messages_fts USING fts5(
        content,
        content=messages,
        content_rowid=id
      );

      -- Populate FTS with existing data
      INSERT INTO messages_fts(rowid, content)
        SELECT id, content FROM messages;

      -- Keep FTS in sync on INSERT
      CREATE TRIGGER IF NOT EXISTS messages_fts_insert AFTER INSERT ON messages BEGIN
        INSERT INTO messages_fts(rowid, content) VALUES (new.id, new.content);
      END;

      -- Keep FTS in sync on DELETE
      CREATE TRIGGER IF NOT EXISTS messages_fts_delete AFTER DELETE ON messages BEGIN
        INSERT INTO messages_fts(messages_fts, rowid, content) VALUES('delete', old.id, old.content);
      END;

      -- Keep FTS in sync on UPDATE
      CREATE TRIGGER IF NOT EXISTS messages_fts_update AFTER UPDATE OF content ON messages BEGIN
        INSERT INTO messages_fts(messages_fts, rowid, content) VALUES('delete', old.id, old.content);
        INSERT INTO messages_fts(rowid, content) VALUES (new.id, new.content);
      END;
    `);
  }
}
