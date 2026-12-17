import path from 'node:path';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 3003);
const DB_PATH = process.env.DB_PATH || path.resolve(process.cwd(), 'data/water-utility.db');

const app = createApp({ dbPath: DB_PATH });

app.listen(PORT, () => {
  console.log(`Village Desk Water Utility Lite listening on http://localhost:${PORT}`);
});
