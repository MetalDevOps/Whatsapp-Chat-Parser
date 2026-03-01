import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import { getDb } from './db/connection.js';
import uploadRouter from './routes/upload.js';
import chatsRouter from './routes/chats.js';
import messagesRouter from './routes/messages.js';
import mediaRouter from './routes/media.js';

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(express.json());

// API routes
app.use('/api/upload', uploadRouter);
app.use('/api/chats', chatsRouter);
app.use('/api/chats', messagesRouter);
app.use('/api/media', mediaRouter);

// Serve static client build in production
const clientDist = path.resolve(__dirname, '..', '..', 'client', 'dist');
app.use(express.static(clientDist));
app.get('*', (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

// Initialize DB on startup
getDb();

app.listen(config.port, () => {
  console.log(`Server running on http://localhost:${config.port}`);
});
