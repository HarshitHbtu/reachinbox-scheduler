# ReachInbox – Full-Stack Email Job Scheduler

A production-grade email scheduling service and outreach dashboard built with **TypeScript, Express.js, BullMQ, Redis, PostgreSQL (Prisma), Elasticsearch, Nodemailer (Ethereal SMTP), React, and Tailwind CSS**.

Supports reliable delayed job scheduling (zero cron jobs), restart durability, multi-sender Ethereal SMTP delivery, distributed per-sender hourly rate limiting, live Slack OAuth alerts, full-text Elasticsearch search, image attachments, and a live BullMQ queue dashboard.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend** | Node.js, Express.js, TypeScript, Zod |
| **Queue & Worker** | BullMQ + `ioredis` + `@bull-board/express` (`/admin/queues`) |
| **Database & ORM** | PostgreSQL 16 + Prisma 7 (`@prisma/adapter-pg`) |
| **Search** | Elasticsearch 8 (`@elastic/elasticsearch`) |
| **SMTP** | Nodemailer + Ethereal Email (multi-sender pooled transporters) |
| **Auth & Alerts** | Real Google OAuth 2.0 (`google-auth-library` + `httpOnly` JWT) & Real Slack OAuth (`incoming-webhook`) |
| **Frontend** | React 19, Vite, TypeScript, Tailwind CSS, React Router, Lucide, Sonner |
| **Infrastructure** | Docker Compose (PostgreSQL, Redis with AOF, Elasticsearch) |

---

## Quick Start

### Prerequisites
- Node.js v20+
- Docker Desktop (running)
- Google Cloud OAuth 2.0 Client credentials
- Slack App OAuth credentials (`incoming-webhook` bot scope)

### 1. Start Infrastructure (Postgres, Redis, Elasticsearch)

```bash
docker compose up -d
```

Wait ~15–20 seconds for Elasticsearch to initialize, then verify all containers are running:

```bash
docker compose ps
```

### 2. Configure & Run Backend

```bash
cd backend
cp .env.example .env
# Fill in GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SLACK_CLIENT_ID, SLACK_CLIENT_SECRET, and JWT_SECRET
npm install
npx prisma migrate dev
npx prisma generate
npm run prisma:seed
npm run dev
```

- **API Server:** `http://localhost:4000`
- **Live BullMQ Dashboard:** `http://localhost:4000/admin/queues`

### 3. Ethereal Email Setup (Multi-Sender)

Running `npm run prisma:seed` automatically provisions **3 unique Ethereal Email test accounts** via `https://api.nodemailer.com/user` and stores their SMTP credentials in the `SenderAccount` table. No manual Ethereal signup is required—each sent email also stores its live Ethereal preview URL (`nodemailer.getTestMessageUrl`) directly in the database and Email Detail screen.

### 4. Configure & Run Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

- **Dashboard UI:** `http://localhost:3000`

### 5. OAuth Redirect URIs

- **Google Cloud Console:** `http://localhost:4000/api/auth/google/callback`
- **Slack App (`OAuth & Permissions`):** `http://localhost:4000/api/slack/callback` with Bot Token Scope `incoming-webhook`

---

## Architecture Overview

### 1. Scheduling Without Cron (BullMQ Delayed Jobs)
- When `POST /api/emails/schedule` receives a batch of recipients, it deduplicates addresses, computes staggered `scheduledAt` timestamps using `max(delaySeconds, MIN_SEND_DELAY_MS / 1000)`, persists all `EmailJob` rows in PostgreSQL, bulk-indexes them in Elasticsearch, and enqueues them via `emailQueue.addBulk()` with exact millisecond delays (`scheduledAt - Date.now()`).
- Zero OS crons or Node cron libraries (`node-cron`, `agenda`) are used anywhere.

### 2. Persistence Across Restarts & Idempotency
- **Redis AOF (`--appendonly yes --maxmemory-policy noeviction`):** Delayed jobs and worker metadata survive process kills and container restarts without eviction.
- **PostgreSQL Reconciliation:** On startup, `reconcilePendingJobs()` checks PostgreSQL for any `SCHEDULED`, `RATE_LIMITED`, or `PROCESSING` jobs missing from BullMQ and re-enqueues them with their remaining delay.
- **Idempotency Guarantees:**
  1. Each scheduled row has a unique SHA-256 `idempotencyKey` (`userId | senderId | recipientEmail | subject | scheduledAt`), preventing duplicate DB inserts.
  2. Each BullMQ job uses `jobId = emailJob.id`, preventing duplicate queue entries.
  3. Before calling SMTP, the worker verifies `emailJob.status !== "SENT"` in PostgreSQL, ensuring no email is ever sent twice.

### 3. Concurrency, Send Delay & Distributed Rate Limiting
- **Worker Concurrency:** Configured via `WORKER_CONCURRENCY` (default `5`), allowing parallel processing safely across multiple senders.
- **Minimum Delay Between Sends:** Configured via `MIN_SEND_DELAY_MS` (default **2000 ms / 2 seconds** between sends) using BullMQ's worker `limiter: { max: 1, duration: MIN_SEND_DELAY_MS }` combined with staggered scheduling offsets.
- **Distributed Per-Sender Hourly Rate Limit:** Enforced via an **atomic Redis Lua script** keyed by `rate_limit:sender:{senderId}:{YYYYMMDDHH}` against `MAX_EMAILS_PER_HOUR_PER_SENDER` (or the job's configured hourly limit). Because the check-and-increment runs atomically inside Redis, it is safe across multiple workers and server replicas.
- **Non-Destructive Rescheduling:** When a sender hits its hourly limit, the worker does **not** fail or drop the job. Instead, it allocates an ordered slot in the next available hour using a Redis overflow counter (`rate_limit:overflow:{senderId}:{nextHour}`), updates Postgres + Elasticsearch to `RATE_LIMITED` with the new `scheduledAt`, calls `await job.moveToDelayed(nextRunAt, token)`, and throws `DelayedError`.
- **Live Slack Alert on Rate Limit Hit:** A Redis `SET ... EX 3700 NX` lock ensures Slack is notified **once per sender per hour window** via the user's stored OAuth webhook URL. If the user has not connected Slack (or disconnects it), the notification skips gracefully with no crash; reconnecting resumes alerts immediately without a restart.

### 4. Behavior Under Load (1,000+ Simultaneous Emails)
- `POST /api/emails/schedule` uses Prisma `createMany`, Elasticsearch `bulk`, and BullMQ `addBulk` so scheduling 1,000+ recipients executes in constant round-trips rather than N individual queries.
- Under load against a `200/hr` per-sender cap, the first 200 emails send spaced by at least `MIN_SEND_DELAY_MS`, while emails 201–1,000+ automatically spill into hours `+1`, `+2`, `+3`, etc. (`hourOffset = floor((slot - 1) / hourlyLimit)`), preserving order and preventing a thundering herd at the top of the next hour.

---

## Feature Checklist

### Backend
- [x] Express + TypeScript REST API with Zod validation
- [x] PostgreSQL + Prisma schema (`User`, `SlackIntegration`, `SenderAccount`, `EmailJob`)
- [x] BullMQ delayed job scheduler (no cron) + live Bull Board (`/admin/queues`)
- [x] Multi-sender Ethereal SMTP delivery with live preview URLs & image attachments
- [x] Elasticsearch real-time indexing, startup backfill, and multi-field search (`recipientEmail`, `subject`, `body`, `senderEmail`)
- [x] Configurable `WORKER_CONCURRENCY`, `MIN_SEND_DELAY_MS`, and `MAX_EMAILS_PER_HOUR_PER_SENDER`
- [x] Atomic Redis Lua hourly rate limiting + `moveToDelayed` / `DelayedError` multi-hour rescheduling
- [x] Real Google OAuth 2.0 login + Real Slack OAuth connect/disconnect + live rate-limit Slack webhook alerts
- [x] Restart persistence via Redis AOF + startup DB reconciliation + strict idempotency

### Frontend
- [x] Google OAuth Login screen matching Figma design
- [x] Dashboard with user profile (name, email, avatar), logout, live `Scheduled` / `Sent` counts, and Slack Connect/Disconnect controls
- [x] Debounced Elasticsearch search bar across Scheduled & Sent emails
- [x] Full-page Compose screen with multi-sender selector, CSV/TXT lead upload + detected count + recipient pills, delay/hourly limit inputs, image attachment uploads, and Send Later date/time popover
- [x] Email Detail page with full message body, uploaded image cards, status badge, and clickable Ethereal preview link
- [x] Loading skeletons, empty states, and toast notifications

---

## Assumptions, Shortcuts & Trade-Offs

1. **Single-Process Worker + API:** The BullMQ worker starts inside `server.ts` alongside Express for simple single-command local execution. In production, the worker (`startEmailWorker`) can be extracted into a dedicated horizontally scalable process without code changes because all state lives in Postgres and Redis.
2. **Global vs. Per-Sender Limiter:** BullMQ's built-in worker `limiter` enforces a global minimum 2-second gap across jobs, while per-sender hourly quotas are enforced via atomic Redis Lua counters. For high-throughput multi-tenant production use, BullMQ Pro's per-group rate limiter or separate per-sender queues could isolate tenants further.
3. **Local Attachment Storage:** Uploaded images are stored in `backend/uploads/` and attached directly via Nodemailer. In production, these would be stored in S3/GCS with signed URLs.
4. **Elasticsearch Single-Node Mode:** Docker runs Elasticsearch with `discovery.type=single-node` and security disabled for fast local evaluation.