import { Router } from 'express';
import { getDb } from '../db/connection.js';

const router = Router();

function normalizeStartDate(value: string): string | null {
  const input = value.trim();
  if (!input) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    return `${input}T00:00:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) {
    return `${input}:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(input)) {
    return input;
  }

  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 19);
}

function normalizeEndDate(value: string): string | null {
  const input = value.trim();
  if (!input) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    return `${input}T23:59:59`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) {
    return `${input}:59`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(input)) {
    return input;
  }

  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 19);
}

router.get('/:id/starred-messages', (req, res) => {
  const db = getDb();
  const chatId = Number(req.params.id);
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const limit = Math.min(Math.max(1, Number(req.query.limit) || 100), 500);

  const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(chatId);
  if (!chat) {
    res.status(404).json({ error: 'Chat not found' });
    return;
  }

  const total = (db.prepare(
    'SELECT COUNT(*) as count FROM messages WHERE chat_id = ? AND is_starred = 1'
  ).get(chatId) as any).count as number;

  const messages = db.prepare(`
    SELECT m.*, med.original_filename as media_filename, med.media_type, med.mime_type
    FROM messages m
    LEFT JOIN media med ON m.media_id = med.id
    WHERE m.chat_id = ? AND m.is_starred = 1
    ORDER BY COALESCE(m.starred_at, m.timestamp) DESC, m.id DESC
    LIMIT ? OFFSET ?
  `).all(chatId, limit, offset);

  res.json({
    messages,
    total,
    offset,
    limit,
    hasMore: offset + limit < total,
  });
});

router.get('/:id/timeline', (req, res) => {
  const db = getDb();
  const chatId = Number(req.params.id);

  const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(chatId);
  if (!chat) {
    res.status(404).json({ error: 'Chat not found' });
    return;
  }

  const months = db.prepare(`
    SELECT
      substr(m.timestamp, 1, 7) as month,
      COUNT(*) as count,
      MIN(m.timestamp) as first_timestamp,
      MAX(m.timestamp) as last_timestamp
    FROM messages m
    WHERE m.chat_id = ? AND m.is_system = 0
    GROUP BY substr(m.timestamp, 1, 7)
    ORDER BY month ASC
  `).all(chatId);

  const years = db.prepare(`
    SELECT
      substr(m.timestamp, 1, 4) as year,
      COUNT(*) as count,
      MIN(m.timestamp) as first_timestamp,
      MAX(m.timestamp) as last_timestamp
    FROM messages m
    WHERE m.chat_id = ? AND m.is_system = 0
    GROUP BY substr(m.timestamp, 1, 4)
    ORDER BY year ASC
  `).all(chatId);

  const days = db.prepare(`
    SELECT
      substr(m.timestamp, 1, 10) as day,
      COUNT(*) as count,
      MIN(m.timestamp) as first_timestamp,
      MAX(m.timestamp) as last_timestamp
    FROM messages m
    WHERE m.chat_id = ? AND m.is_system = 0
    GROUP BY substr(m.timestamp, 1, 10)
    ORDER BY day ASC
  `).all(chatId);

  res.json({ months, years, days });
});

router.get('/:id/messages', (req, res) => {
  const db = getDb();
  const chatId = Number(req.params.id);
  const offset = Number(req.query.offset) || 0;
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const search = (req.query.search as string) || '';
  const startDate = normalizeStartDate((req.query.startDate as string) || '');
  const endDate = normalizeEndDate((req.query.endDate as string) || '');

  // Check chat exists
  const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(chatId);
  if (!chat) {
    res.status(404).json({ error: 'Chat not found' });
    return;
  }

  const whereParts = ['m.chat_id = ?'];
  const whereParams: Array<number | string> = [chatId];

  if (search) {
    whereParts.push('m.content LIKE ?');
    whereParams.push(`%${search}%`);
  }
  if (startDate) {
    whereParts.push('m.timestamp >= ?');
    whereParams.push(startDate);
  }
  if (endDate) {
    whereParts.push('m.timestamp <= ?');
    whereParams.push(endDate);
  }

  const whereSql = whereParts.join(' AND ');

  const total = (db.prepare(
    `SELECT COUNT(*) as count FROM messages m WHERE ${whereSql}`
  ).get(...whereParams) as any).count as number;

  const messages = db.prepare(`
    SELECT m.*, med.original_filename as media_filename, med.media_type, med.mime_type
    FROM messages m
    LEFT JOIN media med ON m.media_id = med.id
    WHERE ${whereSql}
    ORDER BY m.sort_order ASC
    LIMIT ? OFFSET ?
  `).all(...whereParams, limit, offset);

  res.json({
    messages,
    total,
    offset,
    limit,
    hasMore: offset + limit < total,
  });
});

router.patch('/:id/messages/:messageId/star', (req, res) => {
  const db = getDb();
  const chatId = Number(req.params.id);
  const messageId = Number(req.params.messageId);

  const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(chatId);
  if (!chat) {
    res.status(404).json({ error: 'Chat not found' });
    return;
  }

  const message = db.prepare(
    'SELECT id, is_starred FROM messages WHERE id = ? AND chat_id = ?'
  ).get(messageId, chatId) as { id: number; is_starred: number } | undefined;

  if (!message) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }

  const explicitValue = req.body?.starred;
  if (explicitValue !== undefined && typeof explicitValue !== 'boolean') {
    res.status(400).json({ error: 'starred must be a boolean' });
    return;
  }

  const nextStarred = typeof explicitValue === 'boolean'
    ? explicitValue
    : message.is_starred === 0;

  const starredAt = nextStarred ? new Date().toISOString() : null;

  db.prepare(
    'UPDATE messages SET is_starred = ?, starred_at = ? WHERE id = ? AND chat_id = ?'
  ).run(nextStarred ? 1 : 0, starredAt, messageId, chatId);

  res.json({
    messageId,
    is_starred: nextStarred ? 1 : 0,
    starred_at: starredAt,
  });
});

router.get('/:id/media', (req, res) => {
  const db = getDb();
  const chatId = Number(req.params.id);
  const type = (req.query.type as string) || '';

  const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(chatId);
  if (!chat) {
    res.status(404).json({ error: 'Chat not found' });
    return;
  }

  let query = `
    SELECT med.id, med.original_filename, med.media_type, med.mime_type, med.file_size,
      (SELECT m.id FROM messages m WHERE m.media_id = med.id LIMIT 1) as message_id,
      (SELECT m.sort_order FROM messages m WHERE m.media_id = med.id LIMIT 1) as message_sort_order
    FROM media med
    WHERE med.chat_id = ?
  `;
  const params: any[] = [chatId];

  if (type) {
    query += ' AND med.media_type = ?';
    params.push(type);
  }

  query += ' ORDER BY med.id ASC';

  const media = db.prepare(query).all(...params);
  res.json(media);
});

export default router;
