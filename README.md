# ReachInbox – Full-Stack Email Job Scheduler

A production-grade email scheduling service and outreach dashboard built with **TypeScript, Express.js, BullMQ, Redis, PostgreSQL (Prisma 7), Elasticsearch, Nodemailer (Ethereal SMTP), React, and Tailwind CSS**.

It supports persistent delayed job scheduling (zero cron jobs), crash/restart recovery, multi-sender SMTP delivery with image attachments, distributed per-sender hourly rate limiting, live Slack OAuth alerts, full-text Elasticsearch search, and a real-time BullMQ queue dashboard.

---

## Live Links

| Service | URL |
| :--- | :--- |
| **Frontend Dashboard (Vercel)** | https://reachinbox-scheduler-iota-liart.vercel.app |
| **Backend API (Railway)** | https://reachinbox-scheduler-production-e4e44c58.up.railway.app |
| **Live BullMQ Dashboard** | https://reachinbox-scheduler-production-e4e44c58.up.railway.app/admin/queues |
| **Hosted SMTP Inbox (Mailpit)** | `https://mailpit-production-b93532ff.up.railway.app` |
<!--| **Demo Video (≤ 5 min)** | `<add-your-loom-or-drive-link>` |-->

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend** | Node.js, Express.js, TypeScript, Zod |
| **Queue & Live Dashboard** | BullMQ, `ioredis`, `@bull-board/api`, `@bull-board/express` |
| **Database & ORM** | PostgreSQL 16 + Prisma 7 (`@prisma/adapter-pg`) |
| **Search** | Elasticsearch 8 (`@elastic/elasticsearch@8`) |
| **SMTP** | Nodemailer + Ethereal Email (local) / Private Mailpit SMTP override (Railway) |
| **Auth & Integrations** | Real Google OAuth 2.0 (`google-auth-library` + `httpOnly` JWT) & Real Slack OAuth (`incoming-webhook`) |
| **Frontend** | React, Vite, TypeScript, Tailwind CSS, React Router, Lucide Icons, Sonner |
| **Infrastructure** | Docker Compose (local), Railway + Vercel (production) |

---

## Project Structure

```text
reachinbox-scheduler/
├── docker-compose.yml            # PostgreSQL, Redis (AOF + noeviction), Elasticsearch
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma         # User, SlackIntegration, SenderAccount, EmailJob
│   │   └── seed.ts               # Seeds 3 unique Ethereal SMTP sender accounts
│   ├── prisma.config.ts
│   └── src/
│       ├── config/               # prisma.ts, redis.ts, elasticsearch.ts
│       ├── middleware/           # authMiddleware.ts (JWT cookie verification)
│       ├── queues/               # emailQueue.ts, emailWorker.ts, rateLimiter.ts
│       ├── routes/               # authRoutes, slackRoutes, emailRoutes, uploadRoutes, bullBoard
│       ├── services/             # smtpService.ts, elasticService.ts, slackService.ts
│       └── server.ts
└── frontend/
    ├── vercel.json               # SPA rewrites for React Router
    └── src/
        ├── components/           # Sidebar, EmailList, ui/
        ├── pages/                # LoginPage, DashboardPage, ComposePage, EmailDetailPage
        ├── services/             # api.ts
        └── types/                # index.ts
```

---

## Local Setup & Running Instructions

### Prerequisites
- Node.js v20+
- Docker Desktop (running)
- Google Cloud OAuth 2.0 Client credentials
- Slack App OAuth credentials (`incoming-webhook` Bot Token Scope)

### 1. Start Infrastructure (PostgreSQL, Redis, Elasticsearch)

```bash
docker compose up -d
```

Wait ~20 seconds for Elasticsearch to initialize, then verify all containers are up:

```bash
docker compose ps
```

### 2. Configure & Run Backend

```bash
cd backend
cp .env.example .env
# Fill in GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SLACK_CLIENT_ID, SLACK_CLIENT_SECRET, JWT_SECRET
npm install
npx prisma migrate dev
npx prisma generate
npm run prisma:seed
npm run dev
```

- **Backend API:** `http://localhost:4000`
- **Live BullMQ Dashboard:** `http://localhost:4000/admin/queues`

### 3. Ethereal Email Setup (Multi-Sender)

Running `npm run prisma:seed` automatically creates **3 unique Ethereal Email SMTP accounts** via `https://api.nodemailer.com/user` and stores them in the `SenderAccount` table (skipping any sender already seeded). No manual Ethereal signup is required. Every email sent locally returns a live Ethereal preview URL (`nodemailer.getTestMessageUrl`), which is saved in PostgreSQL and linked directly on the Email Detail screen.

### 4. Configure & Run Frontend

```bash
cd frontend
cp .env.example .env
# Ensure VITE_API_URL=http://localhost:4000
npm install
npm run dev
```

- **Frontend Dashboard:** `http://localhost:3000`

### 5. OAuth Redirect URIs

Configure both local and production callback URLs in your OAuth apps:

- **Google Cloud Console (Authorized Redirect URIs):**
  - `http://localhost:4000/api/auth/google/callback`
  - `https://reachinbox-scheduler-production-e4e44c58.up.railway.app/api/auth/google/callback`
- **Slack App (`OAuth & Permissions` → Redirect URLs, Bot Scope: `incoming-webhook`):**
  - `http://localhost:4000/api/slack/callback`
  - `https://reachinbox-scheduler-production-e4e44c58.up.railway.app/api/slack/callback`

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Example |
| :--- | :--- | :--- |
| `PORT` | Express server port | `4000` |
| `NODE_ENV` | `development` or `production` (enables `SameSite=None; Secure` cookies) | `development` |
| `FRONTEND_URL` | Allowed CORS origin & OAuth redirect target | `http://localhost:3000` |
| `DATABASE_URL` | PostgreSQL connection URI | `postgresql://postgres:password@localhost:5432/reachinbox?schema=public` |
| `REDIS_URL` | Full Redis URI (used in production; overrides `REDIS_HOST`/`REDIS_PORT`) | `redis://default:pass@host:6379` |
| `REDIS_HOST` / `REDIS_PORT` | Local Redis host & port | `localhost` / `6379` |
| `ELASTICSEARCH_URL` | Elasticsearch endpoint | `http://localhost:9200` |
| `WORKER_CONCURRENCY` | Parallel BullMQ worker job concurrency | `5` |
| `MIN_SEND_DELAY_MS` | Minimum delay between sends in ms | `2000` |
| `MAX_EMAILS_PER_HOUR_PER_SENDER` | Default per-sender hourly email cap | `200` |
| `JWT_SECRET` | Secret for signing session cookies & Slack OAuth state | `strong-random-secret` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` | Real Google OAuth 2.0 credentials | — |
| `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET` / `SLACK_REDIRECT_URI` | Real Slack OAuth credentials | — |
| `SMTP_OVERRIDE_HOST` / `SMTP_OVERRIDE_PORT` / `MAILPIT_PUBLIC_URL` | Optional production SMTP override (leave unset locally for Ethereal) | `mailpit.railway.internal` / `1025` |

### Frontend (`frontend/.env`)

| Variable | Description | Example |
| :--- | :--- | :--- |
| `VITE_API_URL` | Backend base URL (must include `http://` or `https://`) | `http://localhost:4000` |

---

## Architecture Overview

### 1. Core Scheduling (BullMQ Delayed Jobs — Zero Cron)
- No OS-level cron or Node cron libraries (`node-cron`, `agenda`, etc.) are used anywhere.
- When `POST /api/emails/schedule` receives a batch of leads, the backend deduplicates addresses, calculates staggered timestamps (`startTime + index * max(delaySeconds, MIN_SEND_DELAY_MS / 1000)`), inserts rows into PostgreSQL via `createMany`, bulk-indexes them into Elasticsearch, and pushes all jobs to BullMQ via `emailQueue.addBulk()` with exact millisecond delays (`scheduledAt - Date.now()`).

### 2. Persistence Across Restarts & Idempotency
- **Redis Persistence:** Redis runs with `--appendonly yes --maxmemory-policy noeviction` so delayed BullMQ jobs survive process kills and container restarts without key eviction.
- **Startup Reconciliation:** On server boot, `reconcilePendingJobs()` queries PostgreSQL for any `SCHEDULED`, `RATE_LIMITED`, or `PROCESSING` jobs absent from BullMQ and re-enqueues them with their remaining delay.
- **Three-Layer Idempotency:**
  1. Each email row has a unique SHA-256 `idempotencyKey` (`userId | senderId | recipientEmail | subject | scheduledAt`) enforced by a PostgreSQL unique constraint.
  2. Each BullMQ job uses `jobId = emailJob.id`, preventing duplicate queueing.
  3. Before sending via SMTP, the worker verifies `emailJob.status !== "SENT"` in PostgreSQL, ensuring no email is ever delivered twice.

### 3. Concurrency, Minimum Send Delay & Distributed Rate Limiting
- **Worker Concurrency:** Configured via `WORKER_CONCURRENCY` (default `5`), processing jobs safely in parallel across multiple senders.
- **Minimum Delay Between Sends:** Configured via `MIN_SEND_DELAY_MS` (**2000 ms / 2 seconds** by default) enforced via BullMQ's worker `limiter: { max: 1, duration: MIN_SEND_DELAY_MS }` combined with staggered schedule offsets.
- **Per-Sender Hourly Rate Limit (Redis Lua):** Enforced atomically across workers/instances using a Redis Lua script on `rate_limit:sender:{senderId}:{YYYYMMDDHH}` against `MAX_EMAILS_PER_HOUR_PER_SENDER` (or the job's configured hourly limit).
- **Non-Destructive Rescheduling:** When a sender hits its hourly cap, jobs are never dropped or failed. The limiter allocates an ordered slot in the next available hour via `rate_limit:overflow:{senderId}:{nextHour}`, updates PostgreSQL and Elasticsearch to `RATE_LIMITED` with the new `scheduledAt`, calls `await job.moveToDelayed(nextRunAt, token)`, and throws BullMQ's `DelayedError`.

### 4. Live Slack OAuth Alerts on Rate-Limit Hit
- Users connect Slack via `GET /api/slack/connect` → real Slack OAuth (`incoming-webhook` scope) → `GET /api/slack/callback` exchanges the code and stores the webhook URL per user in `SlackIntegration`.
- When a sender reaches its hourly limit, a Redis lock (`SET rate_limit:slack_notified:{senderId}:{window} 1 EX 3700 NX`) ensures **one live Slack notification** is sent per sender per hour window instead of spamming one message per overflowing job.
- Disconnecting Slack (`DELETE /api/slack/disconnect`) removes the stored integration so rate-limit hits skip notifications cleanly without crashing; reconnecting immediately restores alerts with zero redeploys.

### 5. Elasticsearch Indexing & Full-Text Search
- On startup, `ensureEmailsIndex()` ensures the `reachinbox_emails` index exists and `backfillEmailsToElastic()` syncs existing database records.
- Newly scheduled batches are bulk-indexed on creation, and every worker transition (`PROCESSING`, `RATE_LIMITED`, `SENT`, `FAILED`) updates the document in real time.
- `GET /api/emails?tab=scheduled|sent&q=<query>` runs a scoped multi-field search (`recipientEmail`, `subject`, `body`, `senderEmail`) filtered by `userId` and tab status.

### 6. Behavior Under Load (1,000+ Simultaneous Emails)
- Scheduling 1,000+ emails uses constant-round-trip bulk operations (`prisma.emailJob.createMany`, `esClient.bulk`, `emailQueue.addBulk`).
- Against a per-sender limit (e.g., `200/hr`), the first 200 jobs execute spaced by at least `MIN_SEND_DELAY_MS`, while jobs 201–1,000+ spill cleanly across hours `+1`, `+2`, `+3`, etc. (`hourOffset = floor((slotIndex - 1) / hourlyLimit)`), preserving order and preventing a thundering herd at `:00:00`.

---

## Implemented Features

### Backend
- [x] Express + TypeScript REST API with Zod validation and PostgreSQL/Prisma 7 persistence
- [x] BullMQ delayed job scheduler (no cron) + live BullMQ Board at `/admin/queues`
- [x] Multi-sender Ethereal SMTP delivery with cached pooled transporters and image attachments
- [x] Elasticsearch indexing, startup backfill, and multi-field search for scheduled & sent emails
- [x] Configurable `WORKER_CONCURRENCY`, `MIN_SEND_DELAY_MS`, and `MAX_EMAILS_PER_HOUR_PER_SENDER`
- [x] Atomic Redis Lua per-sender hourly rate limiter + `moveToDelayed` / `DelayedError` rescheduling
- [x] Real Google OAuth 2.0 authentication (`httpOnly` JWT sessions)
- [x] Real Slack OAuth connect/disconnect + live rate-limit webhook notifications
- [x] Restart durability (Redis AOF + startup DB reconciliation) & strict idempotency

### Frontend
- [x] Figma-aligned Login screen with real Google OAuth
- [x] Left-sidebar dashboard with user avatar/name/email, logout dropdown, live `Scheduled` & `Sent` counts, Slack Connect/Disconnect controls, and BullMQ Board link
- [x] Debounced Elasticsearch search bar across Scheduled & Sent lists
- [x] Full-page Compose screen with multi-sender selector, CSV/TXT lead upload + detected count + removable recipient pills, delay & hourly limit inputs, image attachment upload & previews, and floating **Send Later** date/time popover
- [x] Email Detail view showing sender/recipient metadata, full body, attached image cards, status badge, and clickable SMTP preview link
- [x] Loading skeletons, empty states, and bottom-right toast notifications

---

## Assumptions, Shortcuts & Trade-Offs

1. **Hosted SMTP on Railway vs. Local Ethereal:** Railway blocks outbound SMTP ports (`25`, `465`, `587`) on Trial/Hobby tiers, causing `smtp.ethereal.email:587` to time out in cloud containers. Locally, the app sends directly through real **Ethereal Email** (`smtp.ethereal.email:587`) and generates real `ethereal.email/message/...` preview URLs. On Railway, optional `SMTP_OVERRIDE_HOST`/`SMTP_OVERRIDE_PORT` environment variables route delivery over Railway's private network to a co-hosted **Mailpit** SMTP server (`axllent/mailpit`) with a live web inbox.
2. **Single-Process API + Worker:** The BullMQ worker boots inside `server.ts` alongside Express to simplify local setup and single-service deployment. Because all queue and rate-limit state lives in Redis and PostgreSQL, `startEmailWorker()` can be split into separate worker replicas with zero logic changes.
3. **Global Min-Delay Limiter + Per-Sender Hourly Cap:** BullMQ's built-in worker `limiter` enforces the minimum 2-second gap between sends globally, while per-sender hourly caps are enforced independently via atomic Redis Lua counters. For large multi-tenant scale, per-sender queues or BullMQ Pro group rate limiters could isolate send spacing per tenant.
4. **Local Filesystem Attachment Storage:** Uploaded image attachments are stored under `backend/uploads/` and attached directly by Nodemailer. In production, attachments would be persisted to S3/GCS (or a mounted Railway Volume) so files survive container redeploys.
5. **Single-Node Elasticsearch:** Configured with `discovery.type=single-node`, `xpack.security.enabled=false`, and `node.store.allow_mmap=false` (required in constrained cloud containers) for straightforward deployment and evaluation.
