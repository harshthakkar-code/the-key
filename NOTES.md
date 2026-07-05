# NOTES

Setup and run commands are in [`README.md`](./README.md). This document covers
the design decisions, trade-offs, and what I'd do next.

## Architecture

Everything is one Next.js App Router app. The UI and API share the same origin
(the API lives under `/api/*`), and the code follows a layered shape; data flows
down into the DB and back up through the client into presentation:

```
schema.ts ─► domain (pure) ─► route handlers (auth + validation + I/O)
                                   │
              query-key factory ◄──┘   apiClient (typed)
                     │
              React Query hooks ─► pages ─► PostCard (presentation only)
```

- **Server** (`src/server/`): `db/schema.ts` → `domain/*` (pure business logic)
  → `db/repo.ts` (Drizzle queries) → consumed by Next.js route handlers in
  `src/app/api/*` that do auth + validation. Thrown `AppError`s are mapped to a
  consistent JSON error envelope by the `runRoute` wrapper in
  `src/server/http.ts`.
- **Client** (`src/`): `lib/apiClient.ts` (typed, same-origin `/api`) +
  `lib/queryKeys.ts` (key factory) → `features/*/hooks.ts` (React Query) → route
  pages → `components/PostCard.tsx` (pure presentation).

### Why a single app + Neon

Collapsing the earlier server/web split into one Next.js app means one Vercel
deploy, no CORS, and the client calling `/api/*` same-origin. The database is
**Neon Postgres** via Drizzle's `neon-http` driver, which is stateless HTTP —
a good fit for Vercel's serverless functions (no connection pool to manage per
invocation). `getDb()` lazily builds the client from `DATABASE_URL`.

## Key design decisions

### Data model — one row per pair, soft-deleted

`saved_posts` holds **exactly one row per `(user_id, post_id)`**, enforced by a
unique index. Un-saving sets `deleted_at`; re-saving clears it and bumps
`saved_at`. This directly satisfies the brief's "reactivate the existing record
rather than create a duplicate":

- `created_at` — first time the pair was ever saved (never changes → history).
- `saved_at` — most recent save/reactivation (orders the saved list).
- `deleted_at` — `NULL` means active/saved; non-null means un-saved.

The unique index is what makes idempotency and "no duplicate active saves" a
**database invariant**, not just application logic — even a concurrent
double-save can't create two rows.

### Business logic is pure and DB-free

`domain/saves.ts` contains `decideSave` / `decideUnsave`, which take the current
record and return a decision (`insert` / `reactivate` / `noop` /
`soft-delete`). `domain/savesService.ts` orchestrates those decisions against a
small `SavesRepo` interface. This means idempotency, reactivation, and count
behavior are unit-tested with an in-memory fake and **no database**
(`tests/saves.domain.test.ts`).

### Where auth lives

`auth/context.ts` centralizes it:

- `resolveUser` reads `x-user-id`, then looks the user (and role) up **from the
  DB** — the client can't self-assign `moderator`. Missing/unknown → `401`.
- `assertCanViewCourse` / `assertCanAccessPost` encode the rules: `404` for a
  missing course/post (checked before enrollment so we don't leak existence),
  `403` for a student acting on a course they're not enrolled in, moderators
  bypass enrollment.
- The saved list (`/saved`) derives the user from auth and takes **no target
  user parameter**, so a student structurally cannot read someone else's list.

### Fetching the flags efficiently (no N+1)

For any page of N posts, hydration uses **two aggregate queries** regardless of
N (`db/repo.ts` → `hydrateFlags`):

1. `savesCount` per post: one grouped `COUNT` over active rows `WHERE post_id IN (…)`.
2. `hasSaved` for the current user: one `SELECT` of active rows for that user
   `WHERE post_id IN (…)`.

Pagination is **keyset/cursor-based** (`(created_at, id)` for the feed,
`(saved_at, id)` for the saved list) with supporting composite indexes, so it
stays correct and efficient as data grows rather than using `OFFSET`.

### Client cache strategy

- A `queryKeys` factory namespaces every key by acting user, so switching
  identity naturally isolates cached data.
- `useToggleSave` does an **optimistic update**: it flips `hasSaved` and adjusts
  `savesCount` across all cached feed pages immediately, removes the post from
  the saved list when un-saving, rolls back on error, and invalidates both on
  settle to reconcile with the server.

### Testing across two drivers (Neon in prod, PGlite in tests)

Production uses Neon over HTTP, but tests need to be fast and offline, so the
shared `DB` type is widened to Drizzle's `PgDatabase` base — both the Neon and
PGlite drivers satisfy it, and `db/repo.ts` uses only the core query builder
that is identical across them. Tests build an in-memory PGlite database
(`tests/helpers/testDb.ts`), apply the same migrations, seed it, and inject it
via `setDbForTests()`. The API integration tests then import the **actual Next
route handler functions** and invoke them with a `Request`, so the 401/403/404,
idempotency, reactivation, and ownership assertions run through the real HTTP
layer without touching the network.

### i18n

All user-facing strings live in `src/i18n/messages.ts` (English + Spanish).
Pluralization uses `Intl.PluralRules` for the saves count, so "1 save" /
"12 saves" (and the Spanish forms) are chosen by CLDR rules rather than a
hand-rolled `=== 1` check.

## Trade-offs & deliberately descoped

- **`neon-http` driver has no multi-statement transactions.** `savePost` /
  `unsavePost` already run as independent statements, and the `saved_posts`
  unique index still guarantees no duplicate active rows, so correctness holds.
  For a stronger atomicity guarantee across the read-decide-write sequence, the
  `neon-serverless` (WebSocket) driver supports transactions.
- **Single-row reactivation** keeps one row per pair (matching the brief). It
  preserves *that a pair has history* but not a full timeline of every
  save/un-save cycle. An append-only event table with a partial unique index
  (`… WHERE deleted_at IS NULL`) would give a full audit trail — see below.
- **Moderator "remove a post"** is out of scope for this slice; moderators can
  view across courses, but post removal wasn't part of the core requirements I
  targeted.
- **`savesCount` is computed on read.** Fine at this scale; a denormalized
  counter would be the move under heavy load (with the same idempotent rules).
- Auth is a stubbed `x-user-id` header with an in-UI switcher instead of a real
  session/JWT, as permitted.
- Migrations/seed are run manually against Neon (not during the Vercel build) to
  keep the build deterministic and avoid mutating data on every deploy.

## What I'd do next (with another day)

- Add the moderator post-removal endpoint (soft delete on `posts`, filtered
  from the feed) plus its authorization tests.
- Add web component tests (React Testing Library for `PostCard` / hooks, a
  Playwright happy-path).
- Offer an append-only `save_events` table variant behind the same repo
  interface for full history, and discuss the concurrency/uniqueness trade-offs.
- Consider `neon-serverless` for transactional save/un-save if stronger
  atomicity is required.
