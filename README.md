# Community Forum — Saved Posts

A single full-stack Next.js app for a course discussion forum with an end-to-end
**Saved Posts** (bookmark) feature: a paginated course feed, a per-user saved
list, idempotent save / un-save with history preservation, hydrated
`hasSaved` / `savesCount` flags, internationalized UI, and tests.

The UI and the API live in **one Next.js App Router project** (API under
`/api/*`), backed by **Neon Postgres**, and deploy to **Vercel** as a single
project.

## Stack

| Layer        | Choice                                               |
| ------------ | ---------------------------------------------------- |
| Language     | TypeScript (strict)                                  |
| Framework    | Next.js (App Router) + React 19                      |
| API          | Next.js route handlers (`src/app/api/*`)             |
| Database     | Neon Postgres + Drizzle ORM (`drizzle-orm/neon-http`)|
| Validation   | Zod                                                  |
| Client state | React Query (TanStack) v5                            |
| Tests        | Vitest (unit + API integration on in-memory PGlite)  |
| Runtime/PM   | Bun                                                  |

## Prerequisites

- [Bun](https://bun.sh) `>= 1.3`
- A Neon Postgres database (connection string)

## Environment

Create a gitignored `.env.local` in the repo root:

```bash
DATABASE_URL="postgresql://<user>:<password>@<host>/<db>?sslmode=require"
```

`DATABASE_URL` is read by the API route handlers, the migration script, and the
seed script. It is never committed.

## Setup & Run

```bash
# 1. Install dependencies
bun install

# 2. Create the schema and seed data on Neon
bun run db:setup        # = db:migrate + db:seed

# 3. Start the app (UI + API) at http://localhost:3000
bun run dev

# 4. Run unit + API tests (offline, in-memory Postgres)
bun run test
```

Other scripts:

```bash
bun run build            # production build
bun run typecheck        # strict tsc
bun run db:migrate       # apply migrations to Neon
bun run db:seed          # (re)seed Neon
bun run db:generate      # regenerate Drizzle SQL after schema changes
```

## Deploying to Vercel

1. Push the repo to GitHub and import it into Vercel (framework auto-detected as
   Next.js; the repo root is the project root).
2. Add the `DATABASE_URL` environment variable in the Vercel project settings.
3. Run `bun run db:setup` locally once (or `bun run db:migrate`) so the Neon
   schema exists — migrations are intentionally **not** run during the Vercel
   build.
4. Deploy. The client calls the API same-origin at `/api/*`, so no CORS or
   separate backend is needed.

## Trying the feature

Open http://localhost:3000. Auth is stubbed, so the top bar has a **"Viewing
as"** switcher — pick any seeded user to change identity (sets the `x-user-id`
header on every request). A **Language** switcher toggles English / Español.

- **Alice** (student) — CS101 + HIST110
- **Bob** (student) — BIO201
- **Carol** (student) — CS101 + BIO201
- **Morgan** (moderator) — can view every course

## API overview

| Method   | Path                              | Notes                                        |
| -------- | --------------------------------- | -------------------------------------------- |
| `GET`    | `/api/courses/:courseId/posts`    | Paginated feed, newest first, hydrated flags |
| `POST`   | `/api/posts/:postId/save`         | Save (idempotent)                            |
| `DELETE` | `/api/posts/:postId/save`         | Un-save (idempotent soft delete)             |
| `GET`    | `/api/saved`                      | Current user's saved list, most-recent first |
| `GET`    | `/api/courses`, `/api/users`, `/api/me` | Demo helpers for the UI                |

Auth is via the `x-user-id` header. List responses use cursor pagination:
`{ items: [...], nextCursor: string | null }`.

See [`NOTES.md`](./NOTES.md) for design decisions, trade-offs, and next steps.
