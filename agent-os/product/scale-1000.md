# Scale to 1,000 users (no new monthly cost)

Edan, 2026-12-15: the first scale stage is **1,000 users**, later up to **5,000**. Add every
improvement that costs nothing (or almost nothing) per month. Rows B170-B184 in `backlog.md`.
Each row still gets its own spec in `agent-os/specs/` before code (spec first, test first).

## Target numbers (for B180 and design choices)

Assumed, until the load test gives the real number:

- 1,000 users = owners and techs in about 150-300 businesses
- Peak hour: 30% of users have the app open, one call every ~20 s each, so ~15 requests/s;
  plan for 5x bursts: **75 requests/s**
- Goal at that load: p95 under 300 ms, errors under 0.5%, no pooler or DB CPU limit hit
- 5,000 users: same design, bigger Supabase compute and more Cloud Run instances; partition
  fast tables by month only above ~1,000 businesses (product spec 8)

## Running B180 (load test)

Actions, "Load test", Run workflow (`scripts/load/README.md`). Default: `full` on the runner's own
stack (Postgres, the API on fakes, 1,000 seeded users), report in the job summary. That number is
a **runner baseline** (API and Postgres share one 4 vCPU runner): use it to spot regressions and
costly calls. The capacity number for Cloud Run plus Supabase Micro needs the cloud environment
and a run with `base_url`; decide compute with that one, not the runner's.

## The rows and why

| Row        | What it buys                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| B170, B171 | Files never pass through the API (no CPU, memory or egress there); small photos save Storage and data  |
| B172, B173 | Slow work (email, push, export, reminders) leaves the request; Postgres queue, no Redis or new service |
| B174       | Storage stays inside the plan quota; `exports` 7 days, `imports` 30 days (product spec 8)              |
| B175       | Many Cloud Run instances can't run out of DB connections                                               |
| B176       | A missing index or a per-row RLS call is caught in CI, not at 1,000 users                              |
| B177       | Insights read a small summary table, not every closed job of the month                                 |
| B178       | Limits hold when Cloud Run runs more than one instance; one runaway client can't hurt others           |
| B179       | Fewer calls and smaller answers for data that rarely changes                                           |
| B180       | A measured capacity number instead of a guess                                                          |
| B181       | We can leave Supabase for plain Postgres if price or limits force it (CI `exit-plan`, infra/README.md) |
| B182, B183 | Data is never lost, and we know restore works (reference/infrastructure.md#backups)                    |
| B184       | Time-ordered ids keep indexes small and allow offline create on the phone                              |

## Rules the rows share

- Four private buckets (product spec 8): `job-media`, `receipts` (7 years; a deleted receipt's photo goes 30 days after delete, Edan #406), `exports` (7 days),
  `imports` (30 days); file rows live in `attachments`. Path `business_id/job_id/uuid`; Storage RLS checks membership like tables do.
  Read links are short-lived (minutes), upload links last up to 2 h (Supabase fixes it), uploads
  have size and MIME limits per bucket
- Storage files are deleted through the Storage API, never by deleting `storage.objects` rows
  (that leaves the file behind)
- Queue jobs carry ids, not personal data; handlers are idempotent (a job may run twice)
- Never cache permissions, memberships or money; a disabled tech is blocked at once (B117)
- Load tests never run against a pilot business. Dev holds the pilot's real data since 2026-12, so
  use local, staging or a still empty prod (B205)

## Money (Edan decides)

None of the rows adds a paid service. Things that cost money, already planned or later:

- **Supabase Pro ($25/mo)** is already needed before the pilot (free pauses, no backups). As of
  Oct 2026 it includes 8 GB DB disk, 100 GB Storage, 250 GB egress, 500 peak Realtime
  connections and $10 compute credit (one Micro). Check https://supabase.com/pricing again
- **Bigger compute** if B180 shows Micro is too small for 1,000 users (a step up is a few tens
  of dollars a month); decide with the B180 number, not before
- **Backups (B182)**: under $1/mo of GCS, needs the cloud environment
- **Load testing** uses k6 (open source) on a GitHub runner, no paid k6 cloud
- PITR (~$100/mo) only at ~$1.5k MRR (reference/infrastructure.md)
