import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const config = {
  port: Number(process.env.PORT) || 3001,
  dataDir: path.resolve(__dirname, '..', 'data'),
  get dbPath() { return path.join(this.dataDir, 'whatsapp.db'); },
  get mediaDir() { return path.join(this.dataDir, 'media'); },
  maxUploadSize: Infinity, // sem limite
};
