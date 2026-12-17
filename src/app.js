import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NOTICE_SEVERITIES,
  REQUEST_STATUSES,
  REQUEST_TYPES,
  createDatabase
} from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');

function csvEscape(value) {
  const str = String(value ?? '');
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function createApp({ dbPath = process.env.DB_PATH || ':memory:' } = {}) {
  const app = express();
  const db = createDatabase(dbPath);
  const startedAt = Date.now();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));
  app.use(express.static(PUBLIC_DIR));

  app.get('/health', (_req, res) => {
    const check = db.prepare('SELECT 1 AS ok').get();
    res.json({
      status: check?.ok === 1 ? 'ok' : 'degraded',
      service: 'village-desk-water-utility-lite',
      version: '1.0.0',
      db: check?.ok === 1 ? 'connected' : 'error',
      uptime_seconds: Math.floor((Date.now() - startedAt) / 1000)
    });
  });

  app.get('/api/meta', (_req, res) => {
    res.json({
      request_types: REQUEST_TYPES,
      request_statuses: REQUEST_STATUSES,
      notice_severities: NOTICE_SEVERITIES
    });
  });

  app.get('/api/notices', (_req, res) => {
    const notices = db
      .prepare('SELECT * FROM conservation_notices WHERE active = 1 ORDER BY id DESC')
      .all();
    res.json({ notices });
  });

  app.post('/api/notices', (req, res) => {
    const { stage_label, severity = 'advisory', headline, message } = req.body || {};
    if (!stage_label || !headline || !message) {
      return res.status(400).json({ error: 'stage_label, headline, and message are required' });
    }
    const safeSeverity = NOTICE_SEVERITIES.includes(severity) ? severity : 'advisory';
    const now = new Date().toISOString();

    const info = db
      .prepare(`
        INSERT INTO conservation_notices (stage_label, severity, headline, message, active, updated_at)
        VALUES (?, ?, ?, ?, 1, ?)
      `)
      .run(String(stage_label).trim(), safeSeverity, String(headline).trim(), String(message).trim(), now);

    const created = db
      .prepare('SELECT * FROM conservation_notices WHERE id = ?')
      .get(info.lastInsertRowid);
    return res.status(201).json(created);
  });

  app.get('/api/accounts', (_req, res) => {
    const accounts = db.prepare('SELECT * FROM accounts ORDER BY account_number ASC').all();
    res.json({ accounts });
  });

  app.get('/api/accounts/:accountNumber/usage', (req, res) => {
    const acctNum = String(req.params.accountNumber || '').trim().toUpperCase();
    const account = db
      .prepare('SELECT * FROM accounts WHERE UPPER(account_number) = ?')
      .get(acctNum);

    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }

    const usage = db
      .prepare('SELECT billing_month, gallons, read_type FROM monthly_usage WHERE account_number = ? ORDER BY billing_month ASC')
      .all(account.account_number);

    const totalGallons = usage.reduce((sum, u) => sum + u.gallons, 0);
    const avgGallons = usage.length ? Math.round(totalGallons / usage.length) : 0;

    return res.json({
      account,
      usage,
      summary: {
        months_recorded: usage.length,
        total_gallons: totalGallons,
        average_monthly_gallons: avgGallons
      }
    });
  });

  app.get('/api/usage.csv', (req, res) => {
    const acctNum = req.query.account ? String(req.query.account).trim().toUpperCase() : null;
    const rows = acctNum
      ? db
          .prepare(`
            SELECT u.account_number, a.holder_name, a.service_address, a.meter_id, u.billing_month, u.gallons, u.read_type
            FROM monthly_usage u
            JOIN accounts a ON a.account_number = u.account_number
            WHERE UPPER(u.account_number) = ?
            ORDER BY u.billing_month ASC
          `)
          .all(acctNum)
      : db
          .prepare(`
            SELECT u.account_number, a.holder_name, a.service_address, a.meter_id, u.billing_month, u.gallons, u.read_type
            FROM monthly_usage u
            JOIN accounts a ON a.account_number = u.account_number
            ORDER BY u.account_number ASC, u.billing_month ASC
          `)
          .all();

    const headers = ['account_number', 'holder_name', 'service_address', 'meter_id', 'billing_month', 'gallons', 'read_type'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((k) => csvEscape(r[k])).join(','));
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="water-utility-usage.csv"');
    res.send(lines.join('\n') + '\n');
  });

  app.get('/api/service-requests', (_req, res) => {
    const requests = db.prepare('SELECT * FROM service_requests ORDER BY id DESC').all();
    res.json({ requests });
  });

  app.get('/api/service-requests.csv', (_req, res) => {
    const rows = db.prepare('SELECT * FROM service_requests ORDER BY id DESC').all();
    const headers = [
      'ticket_code',
      'account_number',
      'request_type',
      'service_address',
      'description',
      'contact_name',
      'status',
      'staff_notes',
      'created_at'
    ];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((k) => csvEscape(r[k])).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="water-utility-service-requests.csv"');
    res.send(lines.join('\n') + '\n');
  });

  app.post('/api/service-requests', (req, res) => {
    const {
      account_number = 'UNLISTED',
      request_type,
      service_address,
      description,
      contact_name = '',
      contact_phone = ''
    } = req.body || {};

    if (!request_type || !REQUEST_TYPES.includes(request_type)) {
      return res.status(400).json({ error: 'Valid request_type is required' });
    }
    if (!service_address || String(service_address).trim().length < 3) {
      return res.status(400).json({ error: 'service_address is required' });
    }
    if (!description || String(description).trim().length < 5) {
      return res.status(400).json({ error: 'description must be at least 5 characters' });
    }

    const row = db.prepare('SELECT MAX(id) AS maxId FROM service_requests').get();
    const next = (row?.maxId || 0) + 1;
    const year = new Date().getUTCFullYear();
    const ticketCode = `WUR-${year}-${String(next).padStart(4, '0')}`;
    const now = new Date().toISOString();

    const info = db
      .prepare(`
        INSERT INTO service_requests (
          ticket_code, account_number, request_type, service_address,
          description, contact_name, contact_phone, status, staff_notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', '', ?)
      `)
      .run(
        ticketCode,
        String(account_number || 'UNLISTED').trim().toUpperCase(),
        request_type,
        String(service_address).trim(),
        String(description).trim(),
        String(contact_name || '').trim(),
        String(contact_phone || '').trim(),
        now
      );

    const created = db
      .prepare('SELECT * FROM service_requests WHERE id = ?')
      .get(info.lastInsertRowid);
    return res.status(201).json(created);
  });

  app.patch('/api/service-requests/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM service_requests WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Service request not found' });
    }

    const { status, staff_notes } = req.body || {};
    const nextStatus = status !== undefined ? status : existing.status;
    if (!REQUEST_STATUSES.includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    const nextNotes = staff_notes !== undefined ? String(staff_notes).trim() : existing.staff_notes;

    db.prepare('UPDATE service_requests SET status = ?, staff_notes = ? WHERE id = ?').run(
      nextStatus,
      nextNotes,
      id
    );

    const updated = db.prepare('SELECT * FROM service_requests WHERE id = ?').get(id);
    return res.json(updated);
  });

  app.locals.db = db;
  return app;
}
