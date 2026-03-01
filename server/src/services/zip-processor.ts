import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Open } from 'unzipper';
import { getDb } from '../db/connection.js';
import { parseChat } from './parser.js';
import { saveMediaFile, getMediaType } from './media-store.js';
import { normalizeTextEncoding } from '../utils/text-encoding.js';

function buildDedupKey(timestamp: string, sender: string | null, content: string): string {
  return `${timestamp}|${sender ?? ''}|${content.slice(0, 100)}`;
}

function buildDedupHash(timestamp: string, sender: string | null, content: string): string {
  const input = `${timestamp}|${sender ?? ''}|${content}`;
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

// Lock map to prevent concurrent processing of the same chat
const chatLocks = new Map<string, Promise<void>>();

async function withChatLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T> {
  // Wait for existing lock if any
  const existing = chatLocks.get(lockKey);
  if (existing) await existing;

  let resolve: () => void;
  const lock = new Promise<void>((r) => { resolve = r; });
  chatLocks.set(lockKey, lock);

  try {
    return await fn();
  } finally {
    resolve!();
    chatLocks.delete(lockKey);
  }
}

export interface CheckZipResult {
  exists: boolean;
  chatName: string;
  existingMessageCount: number;
  newMessageCount: number;
}

export async function checkZip(zipPath: string, originalFilename: string, myName: string): Promise<CheckZipResult> {
  const db = getDb();
  const safeOriginalFilename = normalizeTextEncoding(originalFilename);
  const safeMyName = normalizeTextEncoding(myName);

  const chatName = safeOriginalFilename
    .replace(/\.zip$/i, '')
    .replace(/^WhatsApp Chat\s*-\s*/i, '')
    .trim() || 'Chat';

  const directory = await Open.file(zipPath);
  const files = directory.files;

  const chatFile = files.find(f =>
    f.path.toLowerCase().endsWith('.txt') && !f.path.startsWith('__MACOSX')
  );

  if (!chatFile) {
    throw new Error('No .txt chat file found in ZIP');
  }

  const chatBuffer = await chatFile.buffer();
  const chatText = chatBuffer.toString('utf-8');
  const { messages } = parseChat(chatText, safeMyName);

  if (messages.length === 0) {
    throw new Error('No messages could be parsed from the chat file');
  }

  const existingChat = db.prepare(
    'SELECT id FROM chats WHERE name = ? AND my_name = ?'
  ).get(chatName, safeMyName) as { id: number } | undefined;

  if (!existingChat) {
    return { exists: false, chatName, existingMessageCount: 0, newMessageCount: messages.length };
  }

  // Count existing messages and determine how many new ones would be added
  const existingRows = db.prepare(
    'SELECT timestamp, sender, content FROM messages WHERE chat_id = ?'
  ).all(existingChat.id) as Array<{ timestamp: string; sender: string | null; content: string }>;

  const existingKeys = new Set<string>();
  for (const row of existingRows) {
    existingKeys.add(buildDedupKey(row.timestamp, row.sender, row.content));
  }

  let newCount = 0;
  for (const msg of messages) {
    const key = buildDedupKey(msg.timestamp, msg.sender, msg.content);
    if (!existingKeys.has(key)) newCount++;
  }

  return {
    exists: true,
    chatName,
    existingMessageCount: existingRows.length,
    newMessageCount: newCount,
  };
}

export async function processZip(zipPath: string, originalFilename: string, myName: string): Promise<number> {
  const db = getDb();
  const safeOriginalFilename = normalizeTextEncoding(originalFilename);
  const safeMyName = normalizeTextEncoding(myName);

  // Extract chat name from filename: "WhatsApp Chat - Name.zip" -> "Name"
  const chatName = safeOriginalFilename
    .replace(/\.zip$/i, '')
    .replace(/^WhatsApp Chat\s*-\s*/i, '')
    .trim() || 'Chat';

  const lockKey = `${chatName}:${safeMyName}`;

  return withChatLock(lockKey, async () => {
    // Open ZIP
    const directory = await Open.file(zipPath);
    const files = directory.files;

    // Find _chat.txt
    const chatFile = files.find(f =>
      f.path.toLowerCase().endsWith('.txt') && !f.path.startsWith('__MACOSX')
    );

    if (!chatFile) {
      throw new Error('No .txt chat file found in ZIP');
    }

    // Read chat text
    const chatBuffer = await chatFile.buffer();
    const chatText = chatBuffer.toString('utf-8');

    // Parse messages
    const { messages, contactName } = parseChat(chatText, safeMyName);

    if (messages.length === 0) {
      throw new Error('No messages could be parsed from the chat file');
    }

    // Check for existing chat (merge mode)
    const existingChat = db.prepare(
      'SELECT id FROM chats WHERE name = ? AND my_name = ?'
    ).get(chatName, safeMyName) as { id: number } | undefined;

    const mediaFiles = files.filter(f =>
      !f.path.toLowerCase().endsWith('.txt') &&
      !f.path.startsWith('__MACOSX') &&
      f.type === 'File'
    );

    let chatId: number;

    if (existingChat) {
      chatId = existingChat.id;
      await mergeIntoExistingChat(db, chatId, messages, mediaFiles, safeOriginalFilename);
    } else {
      chatId = await createNewChat(db, chatName, contactName, safeMyName, safeOriginalFilename, messages, mediaFiles);
    }

    // Cleanup temp file
    try { fs.unlinkSync(zipPath); } catch { /* ignore */ }

    return chatId;
  });
}

async function createNewChat(
  db: ReturnType<typeof getDb>,
  chatName: string,
  contactName: string,
  myName: string,
  zipFilename: string,
  messages: ReturnType<typeof parseChat>['messages'],
  mediaFiles: any[],
): Promise<number> {
  // Create chat record
  const insertChat = db.prepare(`
    INSERT INTO chats (name, contact_name, my_name, zip_filename)
    VALUES (?, ?, ?, ?)
  `);
  const result = insertChat.run(chatName, contactName, myName, zipFilename);
  const chatId = Number(result.lastInsertRowid);

  // Build a map of filename -> media entry
  const mediaMap = new Map<string, number>();

  const insertMedia = db.prepare(`
    INSERT INTO media (chat_id, original_filename, media_type, mime_type, file_size, file_path)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const file of mediaFiles) {
    try {
      const buffer = await file.buffer();
      const filename = path.basename(file.path);
      const filePath = saveMediaFile(chatId, filename, buffer);
      const { mediaType, mimeType } = getMediaType(filename);

      const mediaResult = insertMedia.run(
        chatId, filename, mediaType, mimeType, buffer.length, filePath
      );
      mediaMap.set(filename, Number(mediaResult.lastInsertRowid));
    } catch {
      // Skip files that fail to extract
    }
  }

  // Insert messages
  const insertMessage = db.prepare(`
    INSERT INTO messages (chat_id, sender, content, timestamp, is_from_me, media_id, is_system, has_edited_marker, sort_order, dedup_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(chat_id, dedup_hash) DO NOTHING
  `);

  const insertMany = db.transaction(() => {
    let messageCount = 0;
    let mediaCount = 0;
    let firstTimestamp: string | null = null;
    let lastTimestamp: string | null = null;

    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      let mediaId: number | null = null;

      if (msg.mediaFilename) {
        mediaId = mediaMap.get(msg.mediaFilename) || null;
        if (mediaId) mediaCount++;
      }

      const result = insertMessage.run(
        chatId,
        msg.sender,
        msg.content,
        msg.timestamp,
        msg.isFromMe ? 1 : 0,
        mediaId,
        msg.isSystem ? 1 : 0,
        msg.hasEditedMarker ? 1 : 0,
        i,
        buildDedupHash(msg.timestamp, msg.sender, msg.content),
      );

      if (result.changes > 0 && !msg.isSystem) {
        messageCount++;
        if (!firstTimestamp) firstTimestamp = msg.timestamp;
        lastTimestamp = msg.timestamp;
      }
    }

    // Update chat stats
    db.prepare(`
      UPDATE chats SET
        message_count = ?,
        media_count = ?,
        first_message_at = ?,
        last_message_at = ?
      WHERE id = ?
    `).run(messageCount, mediaCount, firstTimestamp, lastTimestamp, chatId);
  });

  insertMany();
  return chatId;
}

async function mergeIntoExistingChat(
  db: ReturnType<typeof getDb>,
  chatId: number,
  newMessages: ReturnType<typeof parseChat>['messages'],
  mediaFiles: any[],
  zipFilename: string,
): Promise<void> {
  // Get max sort_order
  const maxSortRow = db.prepare(
    'SELECT MAX(sort_order) as max_sort FROM messages WHERE chat_id = ?'
  ).get(chatId) as { max_sort: number | null };
  let nextSortOrder = (maxSortRow.max_sort ?? -1) + 1;

  // Load existing media filenames
  const existingMedia = db.prepare(
    'SELECT id, original_filename FROM media WHERE chat_id = ?'
  ).all(chatId) as Array<{ id: number; original_filename: string }>;
  const existingMediaMap = new Map(existingMedia.map(m => [m.original_filename, m.id]));

  // Process new media files
  const mediaMap = new Map<string, number>();
  const insertMedia = db.prepare(`
    INSERT INTO media (chat_id, original_filename, media_type, mime_type, file_size, file_path)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const file of mediaFiles) {
    try {
      const filename = path.basename(file.path);

      // If media already exists, reuse its ID
      const existingId = existingMediaMap.get(filename);
      if (existingId != null) {
        mediaMap.set(filename, existingId);
        continue;
      }

      const buffer = await file.buffer();
      const filePath = saveMediaFile(chatId, filename, buffer);
      const { mediaType, mimeType } = getMediaType(filename);

      const mediaResult = insertMedia.run(
        chatId, filename, mediaType, mimeType, buffer.length, filePath
      );
      mediaMap.set(filename, Number(mediaResult.lastInsertRowid));
    } catch {
      // Skip files that fail to extract
    }
  }

  // Insert only new messages using ON CONFLICT DO NOTHING (dedup via hash)
  const insertMessage = db.prepare(`
    INSERT INTO messages (chat_id, sender, content, timestamp, is_from_me, media_id, is_system, has_edited_marker, sort_order, dedup_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(chat_id, dedup_hash) DO NOTHING
  `);

  db.transaction(() => {
    for (const msg of newMessages) {
      let mediaId: number | null = null;
      if (msg.mediaFilename) {
        mediaId = mediaMap.get(msg.mediaFilename) || null;
      }

      insertMessage.run(
        chatId,
        msg.sender,
        msg.content,
        msg.timestamp,
        msg.isFromMe ? 1 : 0,
        mediaId,
        msg.isSystem ? 1 : 0,
        msg.hasEditedMarker ? 1 : 0,
        nextSortOrder++,
        buildDedupHash(msg.timestamp, msg.sender, msg.content),
      );
    }

    // Update chat stats
    const stats = db.prepare(`
      SELECT
        COUNT(CASE WHEN is_system = 0 THEN 1 END) as message_count,
        MIN(CASE WHEN is_system = 0 THEN timestamp END) as first_message_at,
        MAX(CASE WHEN is_system = 0 THEN timestamp END) as last_message_at
      FROM messages WHERE chat_id = ?
    `).get(chatId) as any;

    const mediaCount = (db.prepare(
      'SELECT COUNT(*) as cnt FROM media WHERE chat_id = ?'
    ).get(chatId) as any).cnt;

    db.prepare(`
      UPDATE chats SET
        message_count = ?,
        media_count = ?,
        first_message_at = ?,
        last_message_at = ?,
        zip_filename = ?
      WHERE id = ?
    `).run(
      stats.message_count,
      mediaCount,
      stats.first_message_at,
      stats.last_message_at,
      zipFilename,
      chatId,
    );
  })();
}
