import { Router } from 'express';
import path from 'path';
import { getMediaFilePath, getMediaType } from '../services/media-store.js';

const router = Router();

router.get('/:chatId/:filename', (req, res) => {
  const chatId = Number(req.params.chatId);
  const filename = req.params.filename;

  // Prevent path traversal
  const safeName = path.basename(filename);
  const filePath = getMediaFilePath(chatId, safeName);

  if (!filePath) {
    res.status(404).json({ error: 'Media not found' });
    return;
  }

  const { mimeType } = getMediaType(safeName);
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(filePath);
});

export default router;
