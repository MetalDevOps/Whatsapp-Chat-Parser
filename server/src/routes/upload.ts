import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { processZip, checkZip } from '../services/zip-processor.js';
import { normalizeTextEncoding, normalizeUploadFilename } from '../utils/text-encoding.js';

const checkBodySchema = z.object({
  myName: z.string().min(1, 'Nome é obrigatório').max(100).trim().default('Erik'),
});

const confirmBodySchema = z.object({
  myName: z.string().min(1).max(100).trim().default('Erik'),
  uploadToken: z.string().uuid('Token inválido').optional(),
});

const router = Router();

fs.mkdirSync(path.join(config.dataDir, 'uploads'), { recursive: true });

// Upload token store: maps UUID token to file info
const uploadTokens = new Map<string, { filePath: string; originalFilename: string; expiresAt: number }>();

// Clean expired tokens every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [token, info] of uploadTokens) {
    if (info.expiresAt < now) {
      try { fs.unlinkSync(info.filePath); } catch { /* ignore */ }
      uploadTokens.delete(token);
    }
  }
}, 5 * 60 * 1000);

const storage = multer.diskStorage({
  destination: path.join(config.dataDir, 'uploads'),
  filename: (_req, file, cb) => {
    cb(null, `${Date.now()}-${normalizeUploadFilename(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: config.maxUploadSize },
  fileFilter: (_req, file, cb) => {
    const originalName = normalizeUploadFilename(file.originalname).toLowerCase();
    if (file.mimetype === 'application/zip' || originalName.endsWith('.zip')) {
      cb(null, true);
    } else {
      cb(new Error('Only ZIP files are allowed'));
    }
  },
});

// Pre-check: upload ZIP, parse, check for merge, return info + token
router.post('/check', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const parsed = checkBodySchema.safeParse(req.body);
    if (!parsed.success) {
      try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dados inválidos' });
      return;
    }
    const myName = normalizeTextEncoding(parsed.data.myName);
    const originalFilename = normalizeUploadFilename(req.file.originalname);
    const result = await checkZip(req.file.path, originalFilename, myName);

    const uploadToken = crypto.randomUUID();
    uploadTokens.set(uploadToken, {
      filePath: req.file.path,
      originalFilename,
      expiresAt: Date.now() + 30 * 60 * 1000, // 30 min
    });

    res.json({ ...result, uploadToken });
  } catch (err: any) {
    // Clean up temp file on error
    if (req.file) {
      try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    }
    console.error('Upload check error:', err);
    res.status(500).json({ error: err.message || 'Failed to check upload' });
  }
});

// Cancel: clean up temp file
router.delete('/check/:token', (req, res) => {
  const token = req.params.token;
  const tokenInfo = uploadTokens.get(token);
  if (tokenInfo) {
    try { fs.unlinkSync(tokenInfo.filePath); } catch { /* ignore */ }
    uploadTokens.delete(token);
  }
  res.json({ message: 'Cancelled' });
});

// Optionally accept file upload — if Content-Type is JSON, multer skips gracefully
router.post('/', (req, res, next) => {
  const ct = req.headers['content-type'] || '';
  if (ct.includes('multipart/form-data')) {
    upload.single('file')(req, res, next);
  } else {
    next();
  }
}, async (req, res) => {
  let zipPath: string | undefined;
  try {
    const parsed = confirmBodySchema.safeParse(req.body);
    if (!parsed.success && !req.file) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dados inválidos' });
      return;
    }
    const myName = normalizeTextEncoding(parsed.success ? parsed.data.myName : ((req.body.myName as string) || 'Erik'));
    let originalFilename: string;

    const uploadToken = parsed.success ? parsed.data.uploadToken : undefined;

    if (uploadToken && !req.file) {
      // Confirm flow: use previously uploaded temp file via UUID token
      const tokenInfo = uploadTokens.get(uploadToken);
      if (!tokenInfo || tokenInfo.expiresAt < Date.now()) {
        if (tokenInfo) {
          try { fs.unlinkSync(tokenInfo.filePath); } catch { /* ignore */ }
          uploadTokens.delete(uploadToken);
        }
        res.status(400).json({ error: 'Upload token expired or invalid. Please upload again.' });
        return;
      }
      zipPath = tokenInfo.filePath;
      originalFilename = tokenInfo.originalFilename;
      uploadTokens.delete(uploadToken);
    } else if (req.file) {
      // Direct upload (legacy / no-check flow)
      zipPath = req.file.path;
      originalFilename = normalizeUploadFilename(req.file.originalname);
    } else {
      res.status(400).json({ error: 'No file or upload token provided' });
      return;
    }

    const chatId = await processZip(zipPath, originalFilename, myName);
    // Clean up the ZIP file after successful processing
    try { fs.unlinkSync(zipPath); } catch { /* ignore */ }
    res.json({ chatId, message: 'Chat imported successfully' });
  } catch (err: any) {
    // Clean up the ZIP file on error too
    if (zipPath) try { fs.unlinkSync(zipPath); } catch { /* ignore */ }
    console.error('Upload error:', err);
    res.status(500).json({ error: err.message || 'Failed to process upload' });
  }
});

export default router;
