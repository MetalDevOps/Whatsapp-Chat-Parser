import { Router } from 'express';
import { getDb } from '../db/connection.js';
import { removeChatMedia } from '../services/media-store.js';
import { normalizeTextEncoding } from '../utils/text-encoding.js';

const router = Router();

router.get('/', (_req, res) => {
  const db = getDb();
  const chats = db.prepare(`
    SELECT chats.*,
      (SELECT content FROM messages WHERE chat_id = chats.id AND is_system = 0 ORDER BY sort_order DESC LIMIT 1) as last_message_preview
    FROM chats ORDER BY is_pinned DESC, pinned_at DESC, last_message_at DESC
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

router.delete('/:id', (req, res) => {
  const db = getDb();
  const chatId = Number(req.params.id);

  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
  if (!chat) {
    res.status(404).json({ error: 'Chat not found' });
    return;
  }

  // Delete from DB (cascade will handle messages and media records)
  db.prepare('DELETE FROM messages WHERE chat_id = ?').run(chatId);
  db.prepare('DELETE FROM media WHERE chat_id = ?').run(chatId);
  db.prepare('DELETE FROM chats WHERE id = ?').run(chatId);

  // Delete media files
  removeChatMedia(chatId);

  res.json({ message: 'Chat deleted successfully' });
});

export default router;
