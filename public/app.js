const state = {
  meta: { request_types: [], request_statuses: [] },
  accounts: []
};

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function init() {
  const [metaRes, noticesRes, accountsRes] = await Promise.all([
    fetch('/api/meta'),
    fetch('/api/notices'),
    fetch('/api/accounts')
  ]);

  state.meta = await metaRes.json();
  const { notices } = await noticesRes.json();
  const { accounts } = await accountsRes.json();
  state.accounts = accounts || [];

  const banner = document.getElementById('conservation-banner');
  if (notices && notices.length) {
    const n = notices[0];
    banner.innerHTML = `<span class="banner-pill">${esc(n.stage_label)}</span> <strong>${esc(n.headline)}:</strong> ${esc(n.message)}`;
  } else {
    banner.style.display = 'none';
  }

  document.getElementById('sr-type').innerHTML = state.meta.request_types
    .map((t) => `<option value="${esc(t)}">${esc(t)}</option>`)
    .join('');

  const acctSelect = document.getElementById('account-select');
  acctSelect.innerHTML = state.accounts
    .map((a) => `<option value="${esc(a.account_number)}">${esc(a.account_number)} — ${esc(a.holder_name)}</option>`)
    .join('');

  if (state.accounts.length) {
    await loadUsage(state.accounts[0].account_number);
  }
  await loadQueue();
}

async function loadUsage(accountNumber) {
  const res = await fetch(`/api/accounts/${encodeURIComponent(accountNumber)}/usage`);
  const data = await res.json();

  document.getElementById('account-meta').textContent =
    `${data.account.service_address} | Meter ${data.account.meter_id} | ${data.account.service_class}`;
  document.getElementById('u-months').textContent = data.summary.months_recorded;
  document.getElementById('u-total').textContent = data.summary.total_gallons.toLocaleString();
  document.getElementById('u-avg').textContent = data.summary.average_monthly_gallons.toLocaleString();

  const maxGal = Math.max(...data.usage.map((u) => u.gallons), 1);
  document.getElementById('usage-bars').innerHTML = data.usage
    .map((u) => {
      const pct = Math.max(4, Math.round((u.gallons / maxGal) * 100));
      return `
        <div class="bar-row">
          <span class="code">${esc(u.billing_month)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          <span class="bar-val">${u.gallons.toLocaleString()} gal</span>
        </div>
      `;
    })
    .join('');
}

async function loadQueue() {
  const res = await fetch('/api/service-requests');
  const { requests } = await res.json();
  const tbody = document.getElementById('sr-body');

  if (!requests.length) {
    tbody.innerHTML = '<tr><td colspan="5">No service requests recorded.</td></tr>';
    return;
  }

  tbody.innerHTML = requests
    .map((r) => {
      const opts = state.meta.request_statuses
        .map((s) => `<option value="${esc(s)}" ${s === r.status ? 'selected' : ''}>${esc(s)}</option>`)
        .join('');
      return `
        <tr data-id="${r.id}">
          <td class="code">${esc(r.ticket_code)}</td>
          <td><strong>${esc(r.account_number)}</strong><span class="subtext">${esc(r.service_address)}</span></td>
          <td>${esc(r.request_type)}<span class="subtext">${esc(r.description)}</span></td>
          <td><select class="sr-status">${opts}</select></td>
          <td><button type="button" class="btn btn-sm sr-save">Update</button></td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('.sr-save').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tr = btn.closest('tr');
      const status = tr.querySelector('.sr-status').value;
      await fetch(`/api/service-requests/${tr.dataset.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      await loadQueue();
    });
  });
}

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');
    document.getElementById(`view-${tab.dataset.view}`).classList.add('active');
  });
});

document.getElementById('account-select').addEventListener('change', (e) => {
  loadUsage(e.target.value);
});

document.getElementById('sr-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const feedback = document.getElementById('sr-feedback');
  const payload = Object.fromEntries(new FormData(e.currentTarget).entries());

  const res = await fetch('/api/service-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    const created = await res.json();
    feedback.textContent = `Submitted — Ticket ${created.ticket_code}`;
    e.currentTarget.reset();
    await loadQueue();
  } else {
    const err = await res.json();
    feedback.textContent = err.error || 'Submission failed';
  }
});

init();
