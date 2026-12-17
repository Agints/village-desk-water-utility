import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';

function startServer() {
  const app = createApp({ dbPath: ':memory:' });
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((done) => {
            app.locals.db.close();
            server.close(done);
          })
      });
    });
  });
}

test('GET /health returns ok status and connected db', async () => {
  const ctx = await startServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'village-desk-water-utility-lite');
    assert.equal(body.db, 'connected');
  } finally {
    await ctx.close();
  }
});

test('Account usage viewer, conservation notice, meter-check intake, and CSV export', async () => {
  const ctx = await startServer();
  try {
    // 1. Conservation notice banner
    const noticeRes = await fetch(`${ctx.baseUrl}/api/notices`);
    assert.equal(noticeRes.status, 200);
    const { notices } = await noticeRes.json();
    assert.ok(notices.length >= 1);

    // 2. Synthetic account usage history
    const usageRes = await fetch(`${ctx.baseUrl}/api/accounts/WU-1001/usage`);
    assert.equal(usageRes.status, 200);
    const usageData = await usageRes.json();
    assert.equal(usageData.account.account_number, 'WU-1001');
    assert.equal(usageData.usage.length, 6);
    assert.ok(usageData.summary.total_gallons > 0);

    // 3. Submit a meter-check request and update status
    const reqRes = await fetch(`${ctx.baseUrl}/api/service-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        account_number: 'WU-1002',
        request_type: 'Meter Check / Re-Read',
        service_address: '88 Birchwood Dr',
        description: 'Meter cover is stuck and needs manual verification.',
        contact_name: 'Robin Shaw',
        contact_phone: '555-0188'
      })
    });
    assert.equal(reqRes.status, 201);
    const created = await reqRes.json();
    assert.match(created.ticket_code, /^WUR-\d{4}-\d{4}$/);

    const patchRes = await fetch(`${ctx.baseUrl}/api/service-requests/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'scheduled', staff_notes: 'Added to Friday route.' })
    });
    assert.equal(patchRes.status, 200);
    const updated = await patchRes.json();
    assert.equal(updated.status, 'scheduled');

    // 4. CSV exports
    const usageCsv = await fetch(`${ctx.baseUrl}/api/usage.csv?account=WU-1001`);
    assert.equal(usageCsv.status, 200);
    assert.ok((await usageCsv.text()).includes('WU-1001'));

    const srCsv = await fetch(`${ctx.baseUrl}/api/service-requests.csv`);
    assert.equal(srCsv.status, 200);
    assert.ok((await srCsv.text()).includes(created.ticket_code));
  } finally {
    await ctx.close();
  }
});
