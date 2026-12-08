# Production Deployment Guide — IELTS MOCK TESTS (Sarbon Learning Center)

## 1. Prerequisites

- **Database:** Hosted [Turso](https://turso.tech/) libSQL database + read/write auth token
- **Private Object Storage:** Vercel Blob store (`STORAGE_DRIVER=vercel-blob`)
- **Hosting:** Vercel (Node.js runtime; Next.js `16.5.0`)

---

## 2. Required Environment Variables

Set these variables in Vercel Project Settings (Production & Preview):

| Variable | Example / Notes |
| --- | --- |
| `TURSO_DATABASE_URL` | `libsql://your-db-org.turso.io` |
| `TURSO_AUTH_TOKEN` | Turso JWT auth token |
| `AUTH_SECRET` | `openssl rand -hex 32` (at least 32 random chars; **required** in production) |
| `APP_URL` | `https://ielts.sarbon.uz` (exact origin without trailing slash) |
| `STORAGE_DRIVER` | `vercel-blob` |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token |
| `CRON_SECRET` | `openssl rand -hex 24` (sent automatically by Vercel Cron via `Authorization: Bearer <CRON_SECRET>`) |
| `ALLOW_DEMO_SEED` | `0` (never set to `1` in production) |

---

## 3. Database Setup & Content Provisioning

Run these one-time commands pointing `.env.local` or exported environment variables to your production Turso database:

```bash
# 1. Apply Drizzle SQLite/libSQL migrations (35 tables)
npm run db:migrate

# 2. Seed IELTS band conversion tables, assessment criteria, and default settings
npm run db:seed

# 3. Create the production Super Admin account
npm run create-admin -- --username admin --password "<STRONG_UNIQUE_PASSWORD>"

# 4. Import validated IELTS exam packages
npm run import:cambridge19
```

---

## 4. Scheduled Jobs (`vercel.json`)

`vercel.json` configures two protected Vercel Cron routes authenticated via `CRON_SECRET`:

- `/api/cron/finalize-expired` (`*/5 * * * *`): Auto-submits timed-out objective & Writing/Speaking attempts and calculates objective raw/band scores.
- `/api/cron/deadlines` (`0 * * * *`): Sends upcoming assignment deadline reminders to enrolled students.

---

## 5. Security Checklist Before Go-Live

1. Confirm `NODE_ENV=production`, a unique 32+ char `AUTH_SECRET`, and a unique `CRON_SECRET` are set.
2. Confirm demo accounts are either not seeded or removed via **Super Admin -> Platform Settings -> Purge Demo Data**.
3. Verify `/student/login` does not advertise `/teacher/login` or `/admin/login`.
4. Confirm copyrighted exam packages (`content/cambridge-19/`, `content-src/`), local DBs (`data/`), and local uploads (`storage/`) remain excluded from Git (`.gitignore`).
5. Review **Platform Settings** in `/admin/settings` to configure lockout threshold (default `5`), lockout duration (`15` min), timezone (`Asia/Tashkent`), Writing Task 2 weight (`2`), and optional Center Access Gate (`/access`).
