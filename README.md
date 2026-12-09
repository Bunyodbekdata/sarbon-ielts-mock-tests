# IELTS MOCK TESTS — By Sarbon Learning Center

> **Live deployment:** <https://sarbon-ielts-mock-tests.vercel.app> (Vercel project
> `sarbon-ielts-mock-tests`, production branch `main`). Pushing to `main` triggers an
> automatic production deployment once the Vercel Git integration is connected; see
> [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#4-deploying).

A full-stack, bilingual (**English / Oʻzbekcha**) computer-delivered IELTS Mock Testing Platform built exclusively for **Sarbon Learning Center** students, teachers, and administrators.

---

## Core Capabilities

- **Dedicated Portals & Strict Server-Side RBAC**
  - Student Portal (`/student/login`, `/student/activate`, `/student/**`)
  - Teacher Portal (`/teacher/login`, `/teacher/activate`, `/teacher/**`)
  - Super Admin Portal (`/admin/login`, `/admin/**`)
  - Optional Center Access Gateway (`/access`) controlled by Super Admin
- **Computer-Delivered IELTS Examination Suite (`/student/exam/[attemptId]`)**
  - **Listening:** Server-tracked live audio timeline, no `<audio controls>`, no pause/seek/replay controls, reload restoration from server state, 11 IELTS question types (`mcq_single`, `mcq_multi`, `completion`, `matching`, `map_labelling`, `diagram_labelling`, `short_answer`, etc.).
  - **Reading:** Split-screen scrollable passage + questions, text highlighter & notes annotations synced to server, font size controls, flagging, 1–40 question navigator.
  - **Writing:** Split-screen Task 1 (with chart/map visual) & Task 2 prompt + editor, live word count, debounced autosave, automatic student submission PDF generation.
  - **Speaking:** Microphone check, preparation/speaking timers, MediaRecorder WebM/Opus capture, IndexedDB offline buffering & per-slot upload.
  - **Full Mock Test:** Sequential Listening -> Reading -> Writing -> Speaking workflow with overall 0.5-rounded IELTS Band calculation upon teacher publication.
- **Teacher Workspace (`/teacher/**`)**
  - Scoped strictly to groups and students assigned to the teacher.
  - Writing & Speaking criterion-level assessment (with weighted Task 2 formula, checked PDF upload, audio playback/download, and optional documented override).
  - Interactive 5-module Test Builder + validated JSON package importer, scheduled assignments, Recharts group analytics, and feedback manager.
- **Super Admin Control Center (`/admin/**`)**
  - Student & Teacher lifecycle management (`SRB-YYYY-NNNN` / `TCH-NNNN`), one-time activation/reset codes, account unlock/deactivation, Excel/CSV bulk student import with downloadable credentials sheet.
  - Group & teacher/student assignment manager, raw-to-band conversion table editor with bulk rescoring, platform security/exam settings, audit & login logs, demo data purge, and Excel (`.xlsx`)/CSV exports.

---

## Technology Stack

- **Framework:** Next.js `16.5.0` (App Router, Turbopack, `src/proxy.ts` security gateway)
- **Language & Styling:** TypeScript, React `19.3`, Tailwind CSS v4
- **Database:** Turso / libSQL (`@libsql/client`) + Drizzle ORM (35 tables)
- **Authentication:** Argon2id (`@node-rs/argon2`) + opaque SHA-256 cookie sessions + brute-force lockout & IP rate limiting
- **i18n:** `next-intl` (`en` / `uz` Latin)
- **PDF, Spreadsheets & Media:** `@react-pdf/renderer`, `exceljs`, `papaparse`, `music-metadata`, `recharts`
- **Testing:** Vitest

---

## Local Development Quickstart

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env.local` from `.env.example`:
   ```bash
   cp .env.example .env.local
   ```
3. Run database migrations and seed default scoring tables & assessment criteria:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
4. Create initial Super Admin account (password is read from the `ADMIN_PASSWORD` env var or prompted securely):
   ```bash
   ADMIN_PASSWORD="ChangeMe2026!" npm run create-admin -- --login admin --name "Super Admin"
   ```
5. (Optional) Import Cambridge 19 & Sarbon packages and seed demo data (`DEMO – IELTS Intensive B2`):
   ```bash
   npm run import:cambridge19
   npm run seed:demo
   ```
   > `content/cambridge-19/` is git-ignored (licensed material), so a fresh clone has
   > no demo tests: `seed:demo` creates the demo users and group, prints a warning,
   > and the test cards stay empty until you import a package or build a test in the
   > Test Builder.
6. Start the development server:
   ```bash
   npm run dev
   ```

### Seeded Verification Credentials (Development Demo Only)

| Role | Entry URL | Login ID | Password |
| --- | --- | --- | --- |
| Super Admin | `/admin/login` | `admin` | `SarbonAdmin2026!` |
| Teacher | `/teacher/login` | `TCH-DEMO-01` | `SarbonDemo2026!` |
| Student | `/student/login` | `SRB-DEMO-0001` | `SarbonDemo2026!` |

> **Before going live:** Purge all demo users, groups, and attempts from **Super Admin -> Settings -> Purge Demo Data** (or `POST /api/admin/purge-demo`) and rotate the `admin` password.

---

## Scripts & Documentation

- `npm run typecheck` — TypeScript strict check
- `npm run lint` — ESLint check
- `npm run test` — Run all Vitest suites
- `npm run build` — Production Turbopack build

Additional documentation:
- [System Architecture](docs/ARCHITECTURE.md)
- [Educational Materials Inspection & Validation Report](docs/MATERIALS_REPORT.md)
- [Production Deployment Guide](docs/DEPLOYMENT.md)
