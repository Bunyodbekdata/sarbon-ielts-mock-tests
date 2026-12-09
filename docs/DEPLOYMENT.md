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

> **Why Turso and Blob are mandatory on Vercel:** the serverless filesystem is
> ephemeral and read-only outside `/tmp`. The local defaults (`file:./data/dev.db`
> and `STORAGE_DRIVER=local`) work on a laptop but lose every write on Vercel —
> logins, attempts, PDFs and audio uploads would disappear after a redeploy or a
> cold start. There is no "just deploy it" path without a hosted database.

---

## 3. Database Setup & Content Provisioning

Run these one-time commands pointing `.env.local` or exported environment variables to your production Turso database:

```bash
# 1. Apply Drizzle SQLite/libSQL migrations (35 tables)
npm run db:migrate

# 2. Seed IELTS band conversion tables, assessment criteria, and default settings
npm run db:seed

# 3. Create the production Super Admin account (password comes from the env var
#    or an interactive prompt; there are no --username/--password flags)
ADMIN_PASSWORD="<STRONG_UNIQUE_PASSWORD>" npm run create-admin -- --login admin --name "Super Admin"

# 4. Import validated IELTS exam packages (optional; licensed content is not in the repo)
npm run import:cambridge19
```

---

## 4. Deploying

The project is already linked to the Vercel project `sarbon-ielts-mock-tests`
(production alias `https://sarbon-ielts-mock-tests.vercel.app`).

**Manual deploy from a checkout** (works without the Git integration):

```bash
npx vercel whoami          # must print your Vercel username
npx vercel deploy --prod   # builds on Vercel and re-points the production alias
```

**Automatic deploys on every push** additionally require connecting the repository
once — either in the Vercel dashboard (*Project → Settings → Git → Connect*) or with:

```bash
npx vercel git connect
```

`vercel git connect` fails with “Failed to connect … Make sure there aren't any
typos …” when the Vercel GitHub App has not been authorised for the account; in
that case use the dashboard flow (it installs the app as part of the same step).

---

## 5. Scheduled Jobs (`vercel.json`)

`vercel.json` configures two protected Vercel Cron routes authenticated via `CRON_SECRET`:

- `/api/cron/finalize-expired` (`0 2 * * *`, daily at 02:00 UTC): Auto-submits timed-out objective & Writing/Speaking attempts and calculates objective raw/band scores. Expired attempts are also finalised lazily on the student's next request, so the cron is a backstop rather than the only path.
- `/api/cron/deadlines` (`0 4 * * *`, daily at 04:00 UTC): Sends upcoming assignment deadline reminders to enrolled students.

> Vercel Hobby accounts are limited to two daily cron jobs; adjust the schedules
> in `vercel.json` (and here) if you upgrade or need finer granularity.

---

## 6. Security Checklist Before Go-Live

1. Confirm `NODE_ENV=production`, a unique 32+ char `AUTH_SECRET`, and a unique `CRON_SECRET` are set.
2. Confirm demo accounts are either not seeded or removed via **Super Admin -> Platform Settings -> Purge Demo Data**.
3. Verify `/student/login` does not advertise `/teacher/login` or `/admin/login`.
4. Confirm copyrighted exam packages (`content/cambridge-19/`, `content-src/`), local DBs (`data/`), and local uploads (`storage/`) remain excluded from Git (`.gitignore`).
5. Review **Platform Settings** in `/admin/settings` to configure lockout threshold (default `5`), lockout duration (`15` min), timezone (`Asia/Tashkent`), Writing Task 2 weight (`2`), and optional Center Access Gate (`/access`).
