import fs from 'fs';
import path from 'path';
import { config } from '../config.js';

function chatMediaDir(chatId: number): string {
  return path.join(config.mediaDir, String(chatId));
}

export function ensureChatMediaDir(chatId: number): string {
  const dir = chatMediaDir(chatId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function saveMediaFile(chatId: number, filename: string, data: Buffer): string {
  const dir = ensureChatMediaDir(chatId);
  const filePath = path.join(dir, filename);
  fs.writeFileSync(filePath, data);
  return filePath;
}

export function getMediaFilePath(chatId: number, filename: string): string | null {
  const filePath = path.join(chatMediaDir(chatId), filename);
  return fs.existsSync(filePath) ? filePath : null;
}

export function removeChatMedia(chatId: number): void {
  const dir = chatMediaDir(chatId);
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export function getMediaType(filename: string): { mediaType: string; mimeType: string } {
  const ext = path.extname(filename).toLowerCase();
  const map: Record<string, { mediaType: string; mimeType: string }> = {
    '.jpg': { mediaType: 'photo', mimeType: 'image/jpeg' },
    '.jpeg': { mediaType: 'photo', mimeType: 'image/jpeg' },
    '.png': { mediaType: 'photo', mimeType: 'image/png' },
    '.gif': { mediaType: 'gif', mimeType: 'image/gif' },
    '.webp': { mediaType: 'sticker', mimeType: 'image/webp' },
    '.mp4': { mediaType: 'video', mimeType: 'video/mp4' },
    '.mov': { mediaType: 'video', mimeType: 'video/quicktime' },
    '.3gp': { mediaType: 'video', mimeType: 'video/3gpp' },
    '.opus': { mediaType: 'audio', mimeType: 'audio/ogg' },
    '.ogg': { mediaType: 'audio', mimeType: 'audio/ogg' },
    '.m4a': { mediaType: 'audio', mimeType: 'audio/mp4' },
    '.aac': { mediaType: 'audio', mimeType: 'audio/aac' },
    '.mp3': { mediaType: 'audio', mimeType: 'audio/mpeg' },
  };
  return map[ext] || { mediaType: 'photo', mimeType: 'application/octet-stream' };
}
