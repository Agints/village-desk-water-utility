# Village Desk Water Utility Lite

**Open-Source Municipal Usage & Service Portal (Apache 2.0)**

Village Desk Water Utility Lite is a lightweight, self-hostable municipal water portal built with Node.js, Express, and embedded SQLite (`node:sqlite`). It gives public water departments a clean, open-source baseline for viewing monthly usage history, publishing conservation notices, logging meter-check and service requests, and exporting CSV reports.

## Features

- **Synthetic Account & Monthly Usage Viewer:** Browse sample municipal accounts (`GET /api/accounts`, `GET /api/accounts/:accountNumber/usage`) with 6-month gallon usage charts and summary totals.
- **Conservation Notice Banner:** Publish and display active municipal conservation stages and advisories (`GET /api/notices`, `POST /api/notices`).
- **Service & Meter-Check Request Intake:** Log and track resident meter re-reads, high-usage inquiries, water quality checks, and hydrant reports (`GET /api/service-requests`, `POST /api/service-requests`, `PATCH /api/service-requests/:id`).
- **CSV Reporting Export:** Downloadable CSV exports for monthly usage (`GET /api/usage.csv`) and service requests (`GET /api/service-requests.csv`).
- **Health & Container Ready:** `GET /health` probe, rootless `Dockerfile`, and `docker-compose.yml` with persistent SQLite volume.

## Quick Start

### Local (Node.js 22.13+ / 24 LTS)

```bash
npm install
npm start
```

Open `http://localhost:3003`.

### Run Automated Smoke Tests

```bash
npm test
```

### Docker Compose (Rootless)

```bash
docker compose up --build
```

## Lite vs. Enterprise

| Capability | Water Utility Lite (Apache 2.0) | Water Utility Enterprise (Agints.com) |
| :--- | :---: | :---: |
| Account & Monthly Usage History Viewer | Included | Included |
| Conservation Stage Notice Banner | Included | Included |
| Meter-Check & Utility Service Request Intake | Included | Included |
| SQLite Local Persistence & CSV Exports | Included | Included |
| Rootless Docker & Health Check Endpoint | Included | Included |
| Utility CIS & Billing System Connectors | — | Enterprise |
| Real-Time AMI Smart-Meter Telemetry Ingestion | — | Enterprise |
| Automated Continuous-Flow Leak Detection & Alerts | — | Enterprise |
| Enterprise SSO / SAML & Multi-District RBAC | — | Enterprise |
| Dual-Region Failover & 24/7/365 Managed SLA | — | Enterprise |

Learn more about Village Desk Enterprise at [agints.com](https://agints.com).

## Security

Please report security vulnerabilities responsibly at [https://agints.com/security/](https://agints.com/security/). See [SECURITY.md](./SECURITY.md) for details.

## License

Licensed under the [Apache License, Version 2.0](./LICENSE). Copyright 2026 GESHA LLC (d/b/a Agints.com).
