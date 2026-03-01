import { Router } from 'express';
import { getDb } from '../db/connection.js';
import { removeChatMedia } from '../services/media-store.js';
import { normalizeTextEncoding } from '../utils/text-encoding.js';

const router = Router();

router.get('/', (_req, res) => {
  const db = getDb();
  const chats = db.prepare(`
    WITH last_msgs AS (
      SELECT chat_id, content,
        ROW_NUMBER() OVER (PARTITION BY chat_id ORDER BY sort_order DESC) as rn
      FROM messages WHERE is_system = 0
    )
    SELECT chats.*, lm.content as last_message_preview
    FROM chats
    LEFT JOIN last_msgs lm ON lm.chat_id = chats.id AND lm.rn = 1
    ORDER BY is_pinned DESC, pinned_at DESC, last_message_at DESC
  `).all()
    .map((chat: any) => ({
      ...chat,
      name: normalizeTextEncoding(chat.name),
      contact_name: normalizeTextEncoding(chat.contact_name),
      my_name: normalizeTextEncoding(chat.my_name),
      zip_filename: chat.zip_filename ? normalizeTextEncoding(chat.zip_filename) : null,
      last_message_preview: chat.last_message_preview ? normalizeTextEncoding(chat.last_message_preview) : null,
    }));
  res.json(chats);
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(Number(req.params.id)) as any;
  if (!chat) {
    res.status(404).json({ error: 'Chat not found' });
    return;
  }
  res.json({
    ...chat,
    name: normalizeTextEncoding(chat.name),
    contact_name: normalizeTextEncoding(chat.contact_name),
    my_name: normalizeTextEncoding(chat.my_name),
    zip_filename: chat.zip_filename ? normalizeTextEncoding(chat.zip_filename) : null,
  });
});

router.patch('/:id/pin', (req, res) => {
  const db = getDb();
  const chatId = Number(req.params.id);
  const { pinned } = req.body;

  if (typeof pinned !== 'boolean') {
    res.status(400).json({ error: 'pinned must be a boolean' });
    return;
  }

  const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(chatId);
  if (!chat) {
    res.status(404).json({ error: 'Chat not found' });
    return;
  }

  const pinnedAt = pinned ? new Date().toISOString() : null;
  db.prepare('UPDATE chats SET is_pinned = ?, pinned_at = ? WHERE id = ?')
    .run(pinned ? 1 : 0, pinnedAt, chatId);

  res.json({ chatId, is_pinned: pinned ? 1 : 0, pinned_at: pinnedAt });
});

router.patch('/:id/my-name', (req, res) => {
  const db = getDb();
  const chatId = Number(req.params.id);
  const { myName } = req.body;

  if (typeof myName !== 'string' || myName.trim().length === 0) {
    res.status(400).json({ error: 'myName must be a non-empty string' });
    return;
  }

  const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(chatId);
  if (!chat) {
    res.status(404).json({ error: 'Chat not found' });
    return;
  }

  const trimmed = normalizeTextEncoding(myName.trim());

  db.transaction(() => {
    db.prepare('UPDATE chats SET my_name = ? WHERE id = ?').run(trimmed, chatId);

    // Recalculate is_from_me for all messages based on new my_name
    const lowerName = trimmed.toLowerCase();
    db.prepare(`
      UPDATE messages SET is_from_me = CASE
        WHEN LOWER(sender) = ? THEN 1
        ELSE 0
      END
      WHERE chat_id = ? AND is_system = 0
    `).run(lowerName, chatId);
  })();

  res.json({ chatId, my_name: trimmed });
});

router.delete('/:id', (req, res) => {
  const db = getDb();
  const chatId = Number(req.params.id);

  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
  if (!chat) {
    res.status(404).json({ error: 'Chat not found' });
    return;
  }

  try {
    // Delete all data in a single transaction to avoid partial deletes
    db.transaction(() => {
      // Drop FTS delete trigger temporarily to avoid conflicts during bulk delete
      db.exec('DROP TRIGGER IF EXISTS messages_fts_delete');

      db.prepare('DELETE FROM messages WHERE chat_id = ?').run(chatId);
      db.prepare('DELETE FROM media WHERE chat_id = ?').run(chatId);
      db.prepare('DELETE FROM chats WHERE id = ?').run(chatId);

      // Rebuild FTS index and restore trigger
      const ftsExists = db.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='messages_fts'"
      ).get();
      if (ftsExists) {
        db.exec("INSERT INTO messages_fts(messages_fts) VALUES('rebuild')");
        db.exec(`
          CREATE TRIGGER IF NOT EXISTS messages_fts_delete AFTER DELETE ON messages BEGIN
            INSERT INTO messages_fts(messages_fts, rowid, content) VALUES('delete', old.id, old.content);
          END;
        `);
      }
    })();
  } catch (err) {
    console.error('Failed to delete chat:', err);
    res.status(500).json({ error: 'Failed to delete chat' });
    return;
  }

  // Delete media files from disk
  removeChatMedia(chatId);

  res.json({ message: 'Chat deleted successfully' });
});

export default router;
