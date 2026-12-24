# Infrastructure and DevOps (English copy)

Source: Hebrew page "ארכיטקטורת DevOps ל-Jovi" (https://claude.ai/artifact/3sgovsHFdHLTUHU7fRHEgm),
prices checked 2026-12-11. Repo decision 0006 changed one thing: Terraform from day one (the page
allowed manual setup in the pilot). Code: `infra/README.md`.

## Recommendation

Supabase + one Docker image on Google Cloud Run + GitHub Actions. About $0 during development and
about $50/month in the pilot. Kubernetes, Argo CD and Keycloak come only with tens of paying
businesses and a team; the same image moves to Kubernetes with no code change.

## Stages

| Stage                       | What runs                                                                                                 | Cost / month |
| --------------------------- | --------------------------------------------------------------------------------------------------------- | ------------ |
| 0 Development               | Local Supabase, Cloud Run free tier, EAS free                                                             | ~$0          |
| 1 Pilot (brother)           | Supabase Pro ($25, required: free pauses after 7 idle days, no backups), Cloud Run, Apple $8, backups <$1 | ~$48         |
| 2 Growth (10-30 businesses) | + staging (second Supabase project and Cloud Run service), Cloud Scheduler                                | ~$96         |
| 3 Scale                     | GKE Autopilot + Nginx ingress + Argo CD (+ Helm)                                                          | ~$270-310    |

V0 sends customer messages by email (Resend free tier: 3,000 a month, 100 a day; ADR 0020).
The API splits the 100 per UTC day (B467, `apps/api/src/platform/email-cap.ts`): 50 login codes, 10
spare, 40 customer, invite and feedback emails (30 for all businesses of one owner, B526). "Your email was
changed" notices count in the 40 and may use the spare; they always go out. When Resend itself says its
quota is used up, waiting emails try again the next UTC day. Raise the numbers there with the plan.
From V1, customer SMS is usage cost: about 1.2 cents per SMS ($0.0083 Twilio + ~$0.004 carrier fee), 3 per
job = about $37 per 1,000 jobs; build it into the price. One-time: Apple $99/year, Google Play $25,
A2P 10DLC about $20 ($4.50 brand + $15 campaign vetting). SMS login codes also cost ~1.2 cents per
login, so use long sessions.

## Tools: used, optional, not needed

- **Used**: Supabase (Postgres, Auth sessions, Realtime, Storage), Cloud Run, Artifact Registry,
  Secret Manager, GitHub Actions with Workload Identity Federation (no JSON keys), Docker
  multi-stage image, EAS Build and EAS Update, Expo Push, Resend email (SMS from V1), Sentry free, Cloudflare DNS,
  Terraform (decision 0006).
- **Not needed now**: Nginx (Cloud Run gives HTTPS and routing; needed only on a VPS or with a GKE
  ingress), Kubernetes and Argo CD (stage 3), Helm (with GKE only).
- **Not needed**: Keycloak. Supabase Auth already covers SMS OTP and roles. For enterprise SSO
  later, check Supabase SSO or WorkOS first.

## Cloud and region

Google Cloud because of Cloud Run: runs the container with no servers, built-in HTTPS, scales to
zero; free tier (180k vCPU-seconds, 2M requests per month) covers the pilot and tens of
businesses; direct path to GKE; keyless GitHub auth. Cold start 1-2 s when idle (min 1 instance
~$10/month removes it). Regions: GCP `us-east1`, Supabase `us-east-1`. Rejected: AWS (Fargate
needs a paid load balancer, harder for one person), Fly/Railway/Render (less control, later
provider move), VPS (cheapest fixed price but you own security, updates, backups).

## Data model verdict

One Postgres is enough; no NoSQL. Everything is related and needs transactions (balances, stock);
per-trade flexibility comes from `jsonb` with GIN; search (`pg_trgm`, full text) and queues stay in
Postgres. Rough size: 1 business/year ~3,600 jobs, ~130 MB DB, ~2 GB photos; 100 businesses over
3 years ~40 GB DB, ~650 GB photos; 1,000 over 5 years ~650 GB DB, ~11 TB photos. Shrink photos on
the phone (10x saving). Partition fast tables by month above 1,000 businesses. The seven gaps it
found (attachments, four buckets, users + memberships, UUIDv7, `business_id`-first indexes and
RLS `select` wrap, `monthly_stats`, Supavisor pooler) are now in the spec (`product-spec.md` 8).
Do not store every GPS point; if live tracking comes, keep only the last position per tech.

## Backups

Goal: a business never loses more than 6 hours of work (Edan, 2026-12-22; less with PITR,
B406), nor years of history.

1. Soft delete with 30-day restore in the app (accidental delete)
2. Append-only ledger: balances can always be rebuilt
3. Audit log by Postgres trigger: fix a data-wrecking bug from the log without a full restore
4. Supabase daily backup (Pro, 7 days; loses up to 24 h, no Storage files)
5. Off-site copy (built, B182; `infra/README.md` Backups): a dump every 6 hours (prod) and daily, one
   before every
   release, nightly files and weekly code to a GCS bucket in `us-central1` where nothing can be
   deleted for 30 days; the jobs can create, never delete, and get a database login that only reads
   (B405, switched on per environment). Keep the 6-hourly ones 30 days, daily and
   release 80 days, monthly 7 years, one cold copy of a photo until 75 days after it is
   deleted. Customer personal data stays at most 90 days in backups (Edan,
   issue #189, B231), so everyone is erased in the monthly copy; erased customers are erased again
   after any restore (B230)
6. Every daily and release backup is restored and checked before it is stored; monthly restore test of
   dev's newest one in GitHub Actions; quarterly manual full restore with timing (B404)

Prevention: migrations only via CI and PR, a check blocks DROP without explicit approval, no prod
DB password on laptops, 2FA and two owners on Supabase, GCP and GitHub.

| Stage  | RPO             | RTO | Adds                                     | Backup cost / month |
| ------ | --------------- | --- | ---------------------------------------- | ------------------- |
| Dev    | n/a             | n/a | weekly manual dump, schema in git        | $0                  |
| Pilot  | 6 h             | 4 h | layers 1-6                               | <$1                 |
| Growth | 6 h, then 2 min | 2 h | Supabase PITR (7 d), when: B406          | ~$1, then ~$100     |
| Scale  | 2 min           | 1 h | PITR 14 d, read replica, quarterly drill | ~$200-250           |

Restoring in Supabase takes the project offline, so restore to a new project first and check.

## First steps when coding starts

Private repo with `apps/mobile`, `apps/api`, `packages/shared`, `supabase/migrations` (done; the
repo is currently public, see `README.md` conflicts) · GCP project with a $10 budget alert ·
WIF between GitHub and GCP · multi-stage Dockerfile (~150 MB) · one workflow: lint and tests on PR,
on the release branch build image, run migrations, deploy to Cloud Run · EAS Build free tier
(15 iOS + 15 Android builds a month) and EAS Update. In this repo all of the GCP setup is now
Terraform (`infra/`).
