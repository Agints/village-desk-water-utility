import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const REQUEST_TYPES = [
  'Meter Check / Re-Read',
  'High Usage Inquiry',
  'Start / Stop Service Inquiry',
  'Water Pressure or Quality Check',
  'Hydrant or Curb-Box Report'
];

export const REQUEST_STATUSES = ['open', 'scheduled', 'completed', 'closed'];
export const NOTICE_SEVERITIES = ['info', 'advisory', 'stage1', 'stage2'];

export function createDatabase(dbPath = ':memory:') {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_number TEXT NOT NULL UNIQUE,
      holder_name TEXT NOT NULL,
      service_address TEXT NOT NULL,
      meter_id TEXT NOT NULL,
      service_class TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
    );

    CREATE TABLE IF NOT EXISTS monthly_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_number TEXT NOT NULL REFERENCES accounts(account_number),
      billing_month TEXT NOT NULL,
      gallons INTEGER NOT NULL,
      read_type TEXT NOT NULL DEFAULT 'manual',
      UNIQUE(account_number, billing_month)
    );

    CREATE TABLE IF NOT EXISTS conservation_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stage_label TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'advisory',
      headline TEXT NOT NULL,
      message TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS service_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_code TEXT NOT NULL UNIQUE,
      account_number TEXT NOT NULL,
      request_type TEXT NOT NULL,
      service_address TEXT NOT NULL,
      description TEXT NOT NULL,
      contact_name TEXT DEFAULT '',
      contact_phone TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      staff_notes TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  const count = db.prepare('SELECT COUNT(*) AS c FROM accounts').get().c;
  if (count === 0) {
    seedData(db);
  }

  return db;
}

function seedData(db) {
  const now = new Date().toISOString();

  const insertAccount = db.prepare(`
    INSERT INTO accounts (account_number, holder_name, service_address, meter_id, service_class, status)
    VALUES (?, ?, ?, ?, ?, 'active')
  `);
  const accounts = [
    ['WU-1001', 'Jordan Avery (Sample)', '142 Sycamore Ln', 'MTR-4401', 'Residential'],
    ['WU-1002', 'Birchwood Bakery (Sample)', '88 Birchwood Dr', 'MTR-4402', 'Commercial'],
    ['WU-1003', 'Civic Library Annex (Sample)', '300 Civic Plaza', 'MTR-4403', 'Municipal']
  ];
  for (const a of accounts) insertAccount.run(...a);

  const insertUsage = db.prepare(`
    INSERT INTO monthly_usage (account_number, billing_month, gallons, read_type)
    VALUES (?, ?, ?, 'manual')
  `);
  const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];
  const usageSeries = {
    'WU-1001': [4100, 3900, 4250, 4600, 5100, 5400],
    'WU-1002': [14200, 13800, 14900, 15100, 16400, 17200],
    'WU-1003': [8400, 8100, 8600, 9200, 9800, 10100]
  };
  for (const [acct, values] of Object.entries(usageSeries)) {
    months.forEach((m, idx) => insertUsage.run(acct, m, values[idx]));
  }

  db.prepare(`
    INSERT INTO conservation_notices (stage_label, severity, headline, message, active, updated_at)
    VALUES (?, ?, ?, ?, 1, ?)
  `).run(
    'Stage 1 Voluntary Conservation',
    'stage1',
    'Voluntary Outdoor Watering Schedule Active',
    'Residents are encouraged to water lawns before 9:00 AM or after 7:00 PM on even/odd address days to reduce peak municipal demand.',
    now
  );

  db.prepare(`
    INSERT INTO service_requests (ticket_code, account_number, request_type, service_address, description, contact_name, contact_phone, status, staff_notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'WUR-2026-0001',
    'WU-1001',
    'Meter Check / Re-Read',
    '142 Sycamore Ln',
    'Requesting manual verification of June meter register reading.',
    'Jordan Avery',
    '555-0142',
    'scheduled',
    'Field technician scheduled for Thursday morning route.',
    now
  );
}
