# Shape: Logo reader and logo file clean-up (B318)

## Scope

B148 built business logos with a `LogoReader` port, a fake and an `off` reader, so customers
still see initials. Edan picked option 1 on #574: a read-only `LogoReader` adapter with the
Supabase secret key, `logos` only (ADR 0015, fourth allowed use). This item adds that adapter,
wires it when config allows, and has the nightly `files.clean_storage` job delete logo files no
one can reach any more (ADR 0015 already lets the remover use `logos`).

No API route or contract changes: `/logo/{token}`, the logo link maker, the receipt page CSP and
the emails already work with any reader (B148). No web or phone change.

## Real reader (`apps/api/src/integrations/storage/supabase.ts`)

- `createSupabaseLogoReader({ url, secretKey, fetch })`, same shape as the writer:
  `READER_BUCKET = "logos"`, `MAX_SECONDS = ATTACHMENT_LINK_SECONDS` (300). A bucket other than
  `logos` or more than 300 seconds: `StorageRefused("logo_read")` before any request. Request:
  `POST /storage/v1/object/sign/<objectPath>` with `{ expiresIn }`, header `apikey: <sb_secret_>`
  only (the key is not a JWT), answers through `answerOf` (same refused/unavailable split, no
  key, url or body in messages). `on: true`, `origin: new URL(url).origin`
- `index.ts`: `createLogoReader(config)`. `STORAGE_PROVIDER=supabase` with `SUPABASE_URL` and a
  `SUPABASE_SECRET_KEY` that starts with `sb_secret_`: the Supabase reader. Anything else:
  `createOffLogoReader()` in every env (as today; a missing key means initials, not a 503 for
  customers). Never the legacy `service_role` JWT
- `server.ts` passes `logoReader: createLogoReader(config)`; `app.ts` already hands it only to
  `createFilesModule` (the `/logo/{token}` route and `logoUrl`). Tests keep the fake or `off`
- Port doc comment in `port.ts` and `app.ts` lose "waits for #574"

## Clean-up (`supabase/migrations/<ts>_logo_cleanup.sql`, pgTAP `supabase/tests/logo_cleanup.sql`)

- `files.business_logos` gains `file_removed_at timestamptz` (null until the file is deleted),
  added to the audit column list (not sensitive). Additive; RLS and grants unchanged
- `files.stale_files(business, max)` is dropped and recreated (return type gains `logo_id uuid`;
  all B174 branches unchanged with `logo_id` null; same grants: `jovi_api` only). New branch:
  `logos` rows of the business with `file_removed_at is null` and either
  `status in ('replaced', 'removed') and ended_at < now() - interval '1 day'` or
  `status = 'pending' and created_at < now() - interval '1 day'`; path `<business_id>/<id>`
- **Age: 1 day** for both. Why: a replaced or removed logo's link answers 404 at once and the
  last signed read link lasts 300 s (plus 60 s cache), so nothing can reach the file after
  minutes; a pending upload link lasts 2 hours. 1 day matches the job's grace for `job-media`
  objects with no row, and keeps a margin for clock skew and a slow finish
- `files.mark_logos_removed(business, ids uuid[]) returns integer`, definer, `jovi_api` only:
  sets `file_removed_at = now()` on rows of that business that the stale rule above still
  answers; a pending one also becomes `removed` with `ended_at = now()` (so a late finish answers
  `not_found`/`file_missing` and a restart `logo_id_taken`, as for any ended logo). Never touches
  a `ready` row or a fresh one
- Port `StaleFiles` gains `markLogosRemoved(businessId, ids)`; `StaleFile` gains `logoId`
- Handler `clean-storage.ts`: a `logos` file is kept only when `logoId` is set and the path is
  exactly `<businessId>/<logoId>`; else skipped and counted. After the batch's `remove`
  succeeds, logo ids go to `markLogosRemoved` (attachment ids still to `markRemoved`). Logs stay
  counts per bucket

## Decisions (autopilot, small and reversible)

- Reader `off` (not "unavailable") when the key is missing in staging or prod: customers see
  the initials, never a broken image; owners still manage logos
- Reader refuses over 300 s itself, so a later caller cannot mint long links with the key
- One `stale_files` function for all buckets (the handler stays one loop), not a second job
- 1-day age for replaced, removed and abandoned logos (above)

## Touches

`apps/api/src/integrations/storage`, `apps/api/src/modules/files`, `apps/api/src/server.ts`,
`apps/api/src/app.ts` (comment), `supabase/migrations`, `supabase/tests`, `infra/README.md`
(rotation note names the fourth use); tables `files.business_logos` (column `file_removed_at`);
functions `files.stale_files`, `files.mark_logos_removed` (new).
