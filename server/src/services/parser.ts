import type { ParsedMessage } from '../types/index.js';

// Regex for WhatsApp message lines:
// [DD/MM/YYYY, HH:MM:SS] Sender: Message
// Handles \u200e (LTR mark), 2 or 4-digit years, optional seconds
const MESSAGE_REGEX = /^\u200e?\[(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s(\d{1,2}:\d{2}(?::\d{2})?)\]\s(?:\u200e)?([^:]+?):\s([\s\S]*)$/;
const SYSTEM_REGEX = /^\u200e?\[(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s(\d{1,2}:\d{2}(?::\d{2})?)\]\s(?:\u200e)?([\s\S]*)$/;
const MEDIA_REGEX = /\u200e?<(?:anexado|attached|adjunto):\s*([^>]+)>/;
const EDITED_MARKER = '<This message was edited>';

function cleanUnicode(text: string): string {
  return text.replace(/[\u200e\u200f\u202a\u202c\u2069\u2066]/g, '');
}

function normalizeTimestamp(dateStr: string, timeStr: string): string {
  // Parse DD/MM/YY or DD/MM/YYYY
  const parts = dateStr.split('/');
  let day = parts[0].padStart(2, '0');
  let month = parts[1].padStart(2, '0');
  let year = parts[2];

  if (year.length === 2) {
    year = `20${year}`;
  }

  // Ensure time has seconds
  const time = timeStr.includes(':') && timeStr.split(':').length === 3
    ? timeStr
    : `${timeStr}:00`;

  return `${year}-${month}-${day}T${time}`;
}

export function parseChat(text: string, myName: string): {
  messages: ParsedMessage[];
  contactName: string;
} {
  const lines = text.split(/\r?\n/);
  const messages: ParsedMessage[] = [];
  let lastMessage: ParsedMessage | null = null;
  const senderCounts: Record<string, number> = {};

  for (const line of lines) {
    const cleaned = cleanUnicode(line);

    // Try message with sender
    const msgMatch = line.match(MESSAGE_REGEX);
    if (msgMatch) {
      const dateStr = cleanUnicode(msgMatch[1]);
      const timeStr = cleanUnicode(msgMatch[2]);
      const sender = cleanUnicode(msgMatch[3]).trim();
      let content = msgMatch[4] || '';

      const timestamp = normalizeTimestamp(dateStr, timeStr);
      const hasEditedMarker = content.includes(EDITED_MARKER);
      if (hasEditedMarker) {
        content = content.replace(EDITED_MARKER, '').trim();
      }

      // Check for media attachment
      const mediaMatch = content.match(MEDIA_REGEX);
      const mediaFilename = mediaMatch ? cleanUnicode(mediaMatch[1]).trim() : null;

      const isFromMe = sender.toLowerCase() === myName.toLowerCase();

      senderCounts[sender] = (senderCounts[sender] || 0) + 1;

      const msg: ParsedMessage = {
        sender,
        content: cleanUnicode(content),
        timestamp,
        isFromMe,
        isSystem: false,
        hasEditedMarker,
        mediaFilename,
      };

      messages.push(msg);
      lastMessage = msg;
      continue;
    }

    // Try system message (no sender)
    const sysMatch = line.match(SYSTEM_REGEX);
    if (sysMatch) {
      const dateStr = cleanUnicode(sysMatch[1]);
      const timeStr = cleanUnicode(sysMatch[2]);
      const content = cleanUnicode(sysMatch[3]).trim();
      const timestamp = normalizeTimestamp(dateStr, timeStr);

      const msg: ParsedMessage = {
        sender: null,
        content,
        timestamp,
        isFromMe: false,
        isSystem: true,
        hasEditedMarker: false,
        mediaFilename: null,
      };

      messages.push(msg);
      lastMessage = msg;
      continue;
    }

    // Multiline continuation
    if (lastMessage && line.trim() !== '') {
      lastMessage.content += '\n' + line;
    }
  }

  // Determine contact name (most frequent non-me sender)
  let contactName = 'Unknown';
  let maxCount = 0;
  for (const [sender, count] of Object.entries(senderCounts)) {
    if (sender.toLowerCase() !== myName.toLowerCase() && count > maxCount) {
      maxCount = count;
      contactName = sender;
    }
  }

  return { messages, contactName };
}
