# IELTS MOCK TESTS — By Sarbon Learning Center: System Architecture

## 1. Complete Project Architecture

**IELTS MOCK TESTS (By Sarbon Learning Center)** is a full-stack computer-delivered IELTS mock testing and academic assessment platform built as a standalone Next.js 16 (App Router) TypeScript application under `ielts-mock-tests/`.

### Technology Stack
| Layer | Choice | Purpose & Notes |
| --- | --- | --- |
| **Framework** | Next.js 16.5 (App Router, React 19, TypeScript strict) | Server Components, Server Actions, Route Handlers, Node.js `proxy.ts` boundary |
| **Styling & UI** | Tailwind CSS v4 (`@theme`), custom Sarbon UI primitives, `lucide-react` | Deep Forest Green `#0C3F30`, Warm Off-White `#F5F4EF`, Muted Gold `#C8A64B`, Soft Sage `#DCEAE0`, Inter font |
| **Database** | Turso (libSQL) via `@libsql/client` + Drizzle ORM (`drizzle-orm/libsql`) | Local dev uses `file:./data/dev.db`; production uses Turso URL + Auth Token |
| **Authentication** | Custom Lucia-style opaque session tokens + `@node-rs/argon2` (Argon2id) | `sarbon_session` httpOnly cookie; SHA-256 token hash in `sessions`; 7d sliding (student/teacher), 8h (admin); 5-attempt lockout for 15 min + IP rate limit |
| **Authorization** | Server-only `src/server/authz.ts` (`import 'server-only'`) | Enforced in every Server Action & Route Handler (`requireRole`, `canAccessStudent`, `canAccessGroup`, `canAccessAttempt`, `canAccessFile`, `canEditTest`) |
| **Storage** | Driver-abstracted `src/server/storage/` (`local` + private `vercel-blob`) | Private files outside `public/`, streamed via authorized `/api/files/[id]` and `/api/exam/[id]/audio/[sectionId]` with HTTP Range support |
| **i18n** | `next-intl` (cookie + `users.locale`, no URL prefixes) | Full UI translation in English (`en`) and Uzbek Latin (`uz`, using `ʻ`). Exam material content stays in its original uploaded language |
| **PDF & Exports** | `@react-pdf/renderer` (`renderToBuffer` + Noto Sans TTF), `exceljs`, `papaparse` | Sarbon-branded Writing Submission PDF, Student Result PDF, CSV/XLSX bulk imports and analytics exports |
| **Charts & Media** | `recharts`, `music-metadata`, Browser `MediaRecorder` + IndexedDB | Band progression charts, MP3 duration inspection, resilient Speaking chunk persistence |

### Security & Deployment Boundaries
- **No public registration:** Students and teachers receive unique Login IDs (e.g., `SRB-2026-0142`, `TCH-0001`) and one-time 48-hour activation/reset codes from Super Admin (or assigned Teacher for student password resets).
- **Separate portals:** `/student/login`, `/teacher/login`, `/admin/login`. Staff portals are never linked on student pages.
- **Optional Institution Access Gate:** Super Admin may enable a shared access code (`/access`, verified against `platform_settings` hash and stored in an HMAC-signed cookie) guarding `/student/*` without replacing individual user auth.
- **Security Headers:** CSP (`self`, `blob:`, `data:` for media/images), `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: microphone=(self)`.

---

## 2. Database Relationship Plan

All IDs are `crypto.randomUUID()` strings. All timestamps are integer UTC milliseconds (displayed in `Asia/Tashkent` by default).

```mermaid
erDiagram
    users ||--o| student_profiles : has
    users ||--o| teacher_profiles : has
    users ||--o{ sessions : owns
    users ||--o{ activation_tokens : receives
    users ||--o{ notifications : receives
    users ||--o{ activity_logs : performs

    groups ||--o{ group_students : contains
    users ||--o{ group_students : enrolled_in
    groups ||--o{ group_teachers : assigned_to
    users ||--o{ group_teachers : teaches

    tests ||--o{ test_sections : contains
    tests ||--o{ full_mock_components : composes
    test_sections ||--o| reading_passages : has
    test_sections ||--o{ question_groups : groups
    question_groups ||--o{ questions : holds
    questions ||--o{ question_options : offers
    question_groups ||--o{ question_options : shares
    questions ||--|| answer_keys : graded_by
    band_tables ||--o{ band_table_rows : defines
    tests }o--|| band_tables : uses

    tests ||--o{ test_assignments : scheduled_via
    groups ||--o{ test_assignments : target_group
    users ||--o{ test_assignments : target_student

    test_assignments ||--o{ exam_attempts : spawns
    tests ||--o{ exam_attempts : attempted_in
    users ||--o{ exam_attempts : taken_by
    exam_attempts ||--o{ exam_attempts : parent_mock

    exam_attempts ||--o{ student_answers : records
    exam_attempts ||--o{ attempt_annotations : highlights
    exam_attempts ||--o{ attempt_events : logs
    exam_attempts ||--o{ writing_submissions : submits_writing
    exam_attempts ||--o| speaking_submissions : submits_speaking
    speaking_submissions ||--o{ audio_recordings : stores

    exam_attempts ||--o{ assessment_results : graded_by
    assessment_results ||--o{ assessment_scores : criterion_scores
    assessment_criteria ||--o{ assessment_scores : measures
    exam_attempts ||--o{ teacher_feedback : receives
    files ||--o{ audio_recordings : backs
    files ||--o{ writing_submissions : backs_pdf
```

### Core Table Groups
1. **Identity & Security:** `users`, `activation_tokens`, `sessions`, `login_attempts`, `student_profiles`, `teacher_profiles`.
2. **Academic Structure:** `groups`, `group_students`, `group_teachers` (`role: owner | assistant | viewer`).
3. **Test Bank:** `tests`, `full_mock_components`, `test_sections`, `reading_passages`, `question_groups`, `questions`, `question_options`, `answer_keys`, `band_tables`, `band_table_rows`.
4. **Examination Runtime:** `test_assignments`, `exam_attempts`, `student_answers`, `attempt_annotations`, `attempt_events`, `writing_submissions`, `speaking_submissions`, `audio_recordings`, `files`.
5. **Grading & Operations:** `assessment_criteria`, `assessment_results`, `assessment_scores`, `teacher_feedback`, `notifications`, `activity_logs`, `platform_settings`.

---

## 3. User Permission Matrix

| Capability / Resource | Student | Teacher (Assigned Groups) | Teacher (Other Groups) | Super Admin |
| --- | --- | --- | --- | --- |
| Login Portal | `/student/login` | `/teacher/login` | `/teacher/login` | `/admin/login` |
| View Own Dashboard & Band Progress | Yes | Own Teacher Dashboard | — | Platform Dashboard |
| View Assigned Tests & Take Exams | Yes (assigned only) | Preview only | No | Preview & Manage |
| View Answer Keys During Active Exam | **Never** | Preview / Edit own | No | Yes |
| Modify Submitted Exam Answers | **Never** | **Never** | **Never** | Rescore via Key Update (logged) |
| View Student Results & History | Own only | Assigned groups only | **No** (unless granted in `group_teachers`) | All |
| Download Writing PDF / Speaking Audio | Own result PDF only | Assigned groups only | No | All |
| Grade Writing / Speaking & Publish | **Never** | Assigned groups only | No | All |
| Upload / Edit / Assign Tests | **Never** | Own tests & assigned groups | No | All tests & all groups |
| Manage Student / Teacher Accounts & Groups | **Never** | Generate student reset codes (assigned) | No | Full CRUD + CSV/XLSX Import |
| Manage Band Tables, Settings, Logs, Purge Demo | **Never** | **Never** | **Never** | Full Access |

---

## 4. Main Application Page Structure

- **Public & Gate:** `/` (redirects to `/student/login`, zero staff links), `/access` (optional institution access code).
- **Student Portal (`/student/*`):**
  - `/student/login`, `/student/activate`
  - `/student` (Dashboard: welcome banner, 5 band cards, assigned test cards, Recharts progress chart, teacher feedback, results history)
  - `/student/tests`, `/student/tests/[assignmentId]` (instructions + Start)
  - `/student/exam/[attemptId]` (full-screen Listening, Reading, Writing, Speaking, or Full Mock hub)
  - `/student/results`, `/student/results/[attemptId]` (module breakdown + Result PDF download)
  - `/student/profile`, `/student/notifications`
- **Teacher Portal (`/teacher/*`):**
  - `/teacher/login`, `/teacher/activate`
  - `/teacher` (Dashboard: 6 summary cards + "Waiting for your review" queue)
  - `/teacher/groups`, `/teacher/groups/[id]`, `/teacher/students/[id]`
  - `/teacher/submissions`, `/teacher/assess/[attemptId]/writing`, `/teacher/assess/[attemptId]/speaking`
  - `/teacher/tests`, `/teacher/tests/new`, `/teacher/tests/[id]/edit`, `/teacher/tests/[id]/preview`
  - `/teacher/assignments`, `/teacher/analytics` (CSV/XLSX export + at-risk detection), `/teacher/feedback`, `/teacher/notifications`
- **Super Admin Portal (`/admin/*`):**
  - `/admin/login`, `/admin` (Platform overview + recent activity)
  - `/admin/students`, `/admin/students/import`, `/admin/students/[id]`
  - `/admin/teachers`, `/admin/teachers/[id]`
  - `/admin/groups`, `/admin/groups/[id]`
  - `/admin/tests`, `/admin/tests/new`, `/admin/tests/[id]/edit`, `/admin/tests/[id]/preview`
  - `/admin/assignments`, `/admin/results`, `/admin/scoring` (band table editor)
  - `/admin/settings`, `/admin/logs`, `/admin/exports`

---

## 5. Examination Engine Architecture

### Server-Authoritative Lifecycle
1. **Idempotent Start (`POST /api/exam/start`):** Validates assignment window (`opens_at <= now <= closes_at`), group/student membership, published test state, and `max_attempts`. Reuses existing `in_progress` attempt if present; otherwise stamps `started_at = now` and `expires_at = now + duration_seconds`. For Full Mock, creates a parent attempt and queues child component attempts.
2. **State Hydration (`GET /api/exam/[id]/state`):** Runs `finalizeIfExpired` first. Uses a strict serializer that strips `answer_keys`. Returns `server_now`, `expires_at`, saved answers, highlights/notes, and computed Listening audio offset (`now - audio_started_at`). Logs `resume` when reconnecting to an active attempt.
3. **Monotonic Batched Autosave (`POST /api/exam/[id]/answers`):** Accepts batches only when `status === 'in_progress'` and `now <= expires_at + 5000` ms grace. Uses `client_seq` comparison so out-of-order requests never overwrite newer edits. Client queues offline edits in `localStorage`/IndexedDB and flushes via `fetch(..., { keepalive: true })`.
4. **Atomic Submission (`POST /api/exam/[id]/submit`) & Expiry:** Executes `UPDATE exam_attempts SET status = ... WHERE id = ? AND status = 'in_progress'` inside a DB transaction. Only the winning request runs automatic scoring (Listening/Reading raw score → band conversion table lookup) or Writing PDF generation + teacher notification. `/api/cron/finalize-expired` sweeps abandoned attempts.
5. **Module-Specific Engines:**
   - **Listening:** Hidden `<audio>` without `controls`; Start gesture triggers playback and stamps `audio_started_at`; pause/seek listeners snap back; MediaSession controls disabled; refresh displays a "Resume audio" gesture overlay seeking to server-calculated offset.
   - **Reading:** Split-screen layout; left passage pane supports S/M/L font size, Range-based `<mark>` highlights, and notes persisted to `attempt_annotations`; right question pane; bottom 1–40 navigator with answered/flagged indicators.
   - **Writing:** Task 1 & Task 2 tabs, `spellCheck=false`, live word count, 3s debounced autosave, paste event logging, server-side Sarbon-branded PDF generation on submit (`awaiting_review`).
   - **Speaking:** Mic check meter, per-question MediaRecorder (`audio/webm;codecs=opus` / `audio/mp4` fallback) with 1s chunks saved in IndexedDB, Part 2 prep timer (60s + notes) → auto-record (120s), exponential retry upload, teacher playback & grading.
   - **Full Mock:** Enforces sequential order (default L → R → W, configurable breaks, optional separate Speaking), locks next component until break ends, auto-starts at `next_component_deadline`, keeps Overall Band as **Pending** until all 4 modules are graded/published.

---

## 6. Development Roadmap

1. **Phase 1 — Analysis & Materials Prep:** Scaffold Next.js 16 repo, extract Cambridge 19 RAR + Sarbon PDF, create `page-map.json`, document architecture. *(Completed)*
2. **Phase 2 — Design System & Bilingual UI:** Tailwind v4 tokens, UI primitives, Student/Teacher/Admin shells, 3 login portals, `en`/`uz` dictionaries & persistent language switcher.
3. **Phase 3 — Database, Auth & Storage Foundation:** Drizzle schema + migrations, Argon2id auth, lockout/rate-limit, `authz.ts`, `proxy.ts`, access gate, local + private Blob storage, seeded criteria/band tables, `create-admin` CLI. *(Checkpoint A)*
4. **Phase 4 — Student Platform:** Dashboard, My Tests, Band Progress charts, Results & Result PDF, Profile, Notifications.
5. **Phase 5 — Examination Engine & Materials Import:** Listening, Reading, Writing (+ PDF), Speaking (+ IndexedDB upload), Full Mock, plus Cambridge 19 & Sarbon content transcription, validation, and import. *(Checkpoint B)*
6. **Phase 6 — Teacher Panel:** Groups, Student details, Submissions queue, Writing/Speaking grading & publishing, Test Builder + Preview, Assignments, Analytics & CSV/XLSX exports.
7. **Phase 7 — Super Admin Panel:** Student/Teacher CRUD + CSV/XLSX import, Groups, Central Test Bank, Results & Rescoring, Band Table editor, Platform Settings, Security/Activity Logs, Demo purge.
8. **Phase 8 — Testing, Verification & Docs:** Vitest unit/security suite, Playwright E2E suite, visual screenshots at 1440px & 390px, `README.md`, `DEPLOYMENT.md`, `SECURITY.md`. *(Checkpoint C)*

---

## 7. Missing Resources, Feasibility Findings & Open Decisions

1. **Design Reference Images Missing:** The 7 UI reference images mentioned in the prompt were not attached; UI is built directly from the written Sarbon visual specification and can be refined once images are supplied.
2. **Production Turso Credentials:** No `TURSO_DATABASE_URL` or `TURSO_AUTH_TOKEN` provided yet; local development uses `file:./data/dev.db`.
3. **Production Object Storage:** Turso stores relational data only; production deployments require a private `BLOB_READ_WRITE_TOKEN` (Vercel Blob) or equivalent object store for Listening MP3s, Speaking recordings, and PDFs.
4. **Deployment Target Assumed:** Architecture targets Vercel (Node.js runtime, Vercel Schedules for `/api/cron/*`).
5. **No Email / SMS Provider:** Account activation and password resets use admin/teacher-generated 48-hour one-time activation codes instead of automated email/SMS delivery.
6. **Cambridge IELTS 19 PDF Feasibility:** The extracted PDF (139 pages, owner-protected but opens with `needs_pass = 0`) contains a text layer only on 19 frontmatter/Test-1-early pages; remaining pages are 1433px-wide scanned images, requiring vision transcription + human staff proofreading. Content directories (`content-src/`, `content/cambridge-19/`) are gitignored; copyright licensing remains Sarbon Learning Center's responsibility.
7. **Band Conversion Raw Rows 0–9:** Official Cambridge tables focus on bands 4.0–9.0; raw score mappings for 0–9 questions are labeled as editable estimates in the database.
8. **Writing & Speaking Rounding Policy:** Default uses Task 2 double-weighting (`(T1 + 2*T2) / 3`) rounded to nearest 0.5 (`nearest_half_up`), configurable by Super Admin.
9. **Uzbek Localization Review:** Complete Latin-script Uzbek (`uz`) translations will be provided and should be reviewed by a native Uzbek IELTS instructor.
10. **Speaking Format:** Asynchronous per-question microphone recording rather than live two-way examiner video.
11. **Full Mock Default Timing:** Default configuration uses Listening (~32 min, audio + 120s review) + Reading (60 min) + Writing (60 min) with Speaking scheduled either inline or separately; all durations and breaks are admin-configurable.
