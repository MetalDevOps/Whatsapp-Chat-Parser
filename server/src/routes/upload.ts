import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { config } from '../config.js';
import { processZip, checkZip } from '../services/zip-processor.js';
import { normalizeTextEncoding, normalizeUploadFilename } from '../utils/text-encoding.js';

const router = Router();

fs.mkdirSync(path.join(config.dataDir, 'uploads'), { recursive: true });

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

    const myName = normalizeTextEncoding((req.body.myName as string) || 'Erik');
    const originalFilename = normalizeUploadFilename(req.file.originalname);
    const result = await checkZip(req.file.path, originalFilename, myName);
    const uploadToken = path.basename(req.file.path);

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
  // Prevent path traversal
  if (token.includes('..') || token.includes('/') || token.includes('\\')) {
    res.status(400).json({ error: 'Invalid token' });
    return;
  }
  const filePath = path.join(config.dataDir, 'uploads', token);
  try { fs.unlinkSync(filePath); } catch { /* ignore */ }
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
  try {
    const myName = normalizeTextEncoding((req.body.myName as string) || 'Erik');
    let zipPath: string;
    let originalFilename: string;

    const uploadToken = req.body.uploadToken as string | undefined;

    if (uploadToken && !req.file) {
      // Confirm flow: use previously uploaded temp file
      if (uploadToken.includes('..') || uploadToken.includes('/') || uploadToken.includes('\\')) {
        res.status(400).json({ error: 'Invalid token' });
        return;
      }
      zipPath = path.join(config.dataDir, 'uploads', uploadToken);
      if (!fs.existsSync(zipPath)) {
        res.status(400).json({ error: 'Upload token expired or invalid. Please upload again.' });
        return;
      }
      // Extract original filename from token (format: timestamp-originalname)
      const dashIdx = uploadToken.indexOf('-');
      originalFilename = dashIdx > 0 ? uploadToken.slice(dashIdx + 1) : uploadToken;
    } else if (req.file) {
      // Direct upload (legacy / no-check flow)
      zipPath = req.file.path;
      originalFilename = normalizeUploadFilename(req.file.originalname);
    } else {
      res.status(400).json({ error: 'No file or upload token provided' });
      return;
    }

    const chatId = await processZip(zipPath, originalFilename, myName);
    res.json({ chatId, message: 'Chat imported successfully' });
  } catch (err: any) {
    console.error('Upload error:', err);
    res.status(500).json({ error: err.message || 'Failed to process upload' });
  }
});

export default router;
