# Shape: Storage base (B170)

## Scope

Rows B170-B174 (`product/scale-1000.md`) need one base: files go from the phone straight to
Supabase Storage with a signed link, never through the API (no API CPU, memory or egress; the
256 KiB body limit stays). This slice: the four private buckets with size and MIME limits, the
`files.attachments` table, a `storage` integration (port, Supabase adapter, fake) and a new
`files` module whose routes mint signed upload and read links for job files (photo, receipt).
B171 (phone shrinks and uploads), B173 (exports), B174 (cleanup) and the import item build on it.

## Buckets (migration, product spec 8)

All `public = false`. Limits are technical defaults, kept equal in the migration and
`storageBuckets` in `packages/shared/src/contract/files.ts` (pgTAP checks the numbers):

| Bucket      | Max   | MIME types                                    | Used now by |
| ----------- | ----- | --------------------------------------------- | ----------- |
| `job-media` | 5 MB  | image/jpeg, image/png, image/webp, image/heic | `photo`     |
| `receipts`  | 10 MB | the images above, application/pdf             | `receipt`   |
| `exports`   | 50 MB | xlsx, text/csv, application/pdf               | B173        |
| `imports`   | 10 MB | xlsx, text/csv                                | import item |

`insert into storage.buckets ... on conflict (id) do update` (safe to repeat). Plain Postgres has
no `storage` schema: `scripts/db/supabase-stub.sql` gets a small copy (`storage.buckets` with
`public`, `file_size_limit`, `allowed_mime_types`; `storage.objects` with `bucket_id`, `name`,
`owner`, `metadata jsonb`), like the `cron` stub. Path is always
`business_id/job_id/attachment_id`, made by the database, never sent by the phone.

## Table `files.attachments` (new schema `files`)

- `id uuid` (sent by the phone), `business_id uuid not null`, `job_id uuid not null` (FK
  `jobs.jobs (business_id, id)`), `kind text` (`photo`, `receipt`), `bucket text`,
  `storage_path text unique`, `mime_type text`, `size_bytes int`, `sha256 text` (64 hex, as the
  phone sent it), `uploaded_by uuid` (FK `identity.users`), `state text` (`pending`, `ready`),
  `created_at`, `updated_at`, `finished_at timestamptz null`, `deleted_at timestamptz null`
- Index `(business_id, job_id, created_at, id)` where `state = 'ready' and deleted_at is null`
  (the list), plus plain `(business_id, job_id)` (start, finish, the job FK) and `(uploaded_by)`
  (the user FK)
- RLS on, no policy, no table grant to `authenticated` or `anon`; `jovi_api` uses only the
  definer functions below (like `identity.invites`). The app reads files through the API
- Audit trigger; every column in `audit.columns`, none personal (ids, hash, type, size)
- Fixture rows of business A and B in `tests/business_isolation.sql`; the new definer functions
  join its `jovi_api` list

## Who may do what (live, in the database)

Door `jobs.file_access(business uuid, job uuid) returns text`, definer, granted to no one (a
cross-module door like `jobs.open_job_counts`; no change to `jobs.jobs`):

- `all`: the caller has `job.view_all` in the business (`platform.can`) and the job is not deleted
- `own`: the job is the caller's (`tech_id`), in `accepted`, `on_the_way` or `arrived`, not
  deleted, in a business the caller is active in (same rule as policy `jobs_read_given`)
- null otherwise

Upload (start, finish) also needs live `platform.can(business, 'job.update_status')`. Read and
list need `all` or `own`. A disabled tech is refused at once (live membership, B29/B117).

## Functions (security definer, `search_path = ''`, `revoke ... from public`)

Granted to `jovi_api`:

- `files.start_upload(business, id, job, kind, mime, size, sha256) returns jsonb`: answers
  `not_found` (no right, no job), `taken` (the id exists for another business, job, kind or
  person, or is already `ready`), else `started` with `bucket` and `path`. A new id inserts a
  `pending` row; the same pending id again changes nothing and answers `started` (a fresh link)
- `files.finish_upload(business, id) returns jsonb`: only the uploader, with the rights above.
  Reads `storage.objects` (`bucket_id`, `name`); none: `missing`. Else sets `ready`,
  `finished_at`, `size_bytes` and `mime_type` from `metadata->>'size'` / `'mimetype'`, answers
  `finished` with the row. Already `ready`: the same answer
- `files.read_target(business, id) returns jsonb`: `bucket` and `path` of a `ready`, not deleted
  file whose job the caller may read; else `not_found`
- `files.job_attachments(business, job, after_created timestamptz, after_id uuid, max int)`:
  `ready`, not deleted rows, oldest first (`created_at, id`), `not_found` when the job can't be read

Granted to `authenticated` (Storage RLS calls them; they answer only a boolean about the caller):

- `files.may_upload(bucket text, name text)`: a `pending` row with that bucket and path,
  uploaded by `auth.uid()`, whose upload rights still hold
- `files.may_read(bucket text, name text)`: a `ready`, not deleted row the caller may read

## Storage RLS (`storage.objects`, scale-1000.md: "checks membership like tables do")

- `insert` to `authenticated` with check `files.may_upload(bucket_id, name)`
- `select` to `authenticated` using `files.may_read(bucket_id, name)`
- No `update` or `delete` policy: no one overwrites or deletes a file directly. `exports` and
  `imports` get no policy now (no one reaches them); B173 and the import item add theirs.
  Deleting files is B174, through the Storage API (scale-1000.md)

## Integration `apps/api/src/integrations/storage`

Port `FileStorage` (`port.ts`), Supabase adapter (`supabase.ts`), fake (`fake.ts`), `index.ts`
picks by `STORAGE_PROVIDER` (`fake` default, `supabase`). With `fake` in `staging` or `prod`
it picks an unavailable adapter instead: every link answers 503 `storage_unavailable`, never a
fake link (config can't require `supabase` there yet: the cloud has no publishable key):

- `signUpload({ bucket, path, accessToken })` -> `{ url, expiresAt }`: `POST
  {SUPABASE_URL}/storage/v1/object/upload/sign/{bucket}/{path}`; answer url made absolute;
  Supabase keeps upload links 2 hours
- `signRead({ bucket, path, accessToken, seconds })` -> `{ url, expiresAt }`: `POST
  .../object/sign/{bucket}/{path}` with `{ expiresIn }`
- The adapter sends the **caller's own access token** (`Authorization: Bearer`) and the
  publishable key (`apikey`), so Storage RLS is the live net. The secret key is never used for
  Storage (`standards/database/rls.md`). Storage says no (400/401/403/404): `StorageRefused`
  (the route logs a warning with step and status, then answers 404: a wrong key would refuse
  every link). Network error or 5xx: `StorageUnavailable` (503, step and status in the cause).
  Signed urls and tokens never go in a log, error or event
- Config (`platform/config.ts`): `STORAGE_PROVIDER`, `SUPABASE_PUBLISHABLE_KEY`
  (`sb_publishable_` prefix check; required with `supabase`, with `SUPABASE_URL`); `.env.example`
- `Caller` gets `accessToken` (set by the token verifier, `platform/http/token.ts`), read only by
  the files module to pass to the port; never logged

## Module `apps/api/src/modules/files` (scaffold with `new-api-module`)

Use cases: `startUpload`, `finishUpload`, `readLink`, `listJobFiles`. Each handler calls
`assertCan` (upload routes) or `assertMember` (read routes) with the body or query business
first, then the definer function, then (only on success) the port. Start commits the `pending`
row before signing (Storage's RLS reads it on its own connection). The use case checks the
MIME type and size against the kind's bucket (`validationFailed`, 400) before any database call.

## Routes (contract: `packages/shared/src/contract/files.ts`, tag `files`)

| Method, path                                 | id                       | Access                       | Answer                                    |
| -------------------------------------------- | ------------------------ | ---------------------------- | ----------------------------------------- |
| `POST /v1/attachments`                       | `startAttachmentUpload`  | `job.update_status`          | 201 `{ attachmentId, upload }` (PUT link) |
| `POST /v1/attachments/{attachmentId}/finish` | `finishAttachmentUpload` | `job.update_status`          | 200 `{ attachment }`                      |
| `GET /v1/attachments/{attachmentId}/link`    | `getAttachmentLink`      | `signed_in` + `assertMember` | 200 `{ url, expiresAt }` (300 s)          |
| `GET /v1/jobs/{jobId}/attachments`           | `listJobAttachments`     | `signed_in` + `assertMember` | 200 `pageOf(attachment)`                  |

- Start body: `id`, `businessId`, `jobId`, `kind`, `mimeType`, `sizeBytes`, `sha256`. Errors:
  400 `validation_failed` (type or size not allowed for the kind), 404 `not_found`, 409
  `attachment_id_taken`, 503 `storage_unavailable`
- Finish body: `businessId`. Errors: 404 `not_found`, 409 `file_missing`
- Link query: `businessId`. Errors: 404 `not_found` (also when Storage refuses), 503
  `storage_unavailable`
- List query: `businessId`, `limit`, `cursor`. Errors: 400 `validation_failed`, 404 `not_found`
- Read routes are `signed_in` because "see jobs" is `all` or `own only` (8.6), which no single
  key holds; the definer function checks it live. `standards/api/http-contract.md` gets this as
  a third named exception. Not `idempotent`: the phone's id makes start safe to repeat, and an
  idempotency answer would store a signed link

## Decisions

- No new product rule. Sources: product spec 8 (four private buckets, path, limits, the
  `attachments` columns), 8.6 (see jobs: all / own only; files only via short signed links),
  F4 (close with photo), scale-1000.md (shared rules), `architecture.md` (vendors behind ports)
- Limits and the 300 s read link are technical defaults in constants, not product rules. Upload
  links last 2 h: Supabase fixes that, we can't set it (scale-1000.md says so)
- On purpose, a tech reads a job's files only while the job is active (`accepted`, `on_the_way`,
  `arrived`). That is stricter than the 24-hour rule for customers after close; B25 may widen it
  when it lands (Out of scope)
- The caller's token, not the secret key, signs: the Storage RLS is a second live check, and the
  secret key stays for Auth admin only
- `sha256` is stored as sent; Storage can't hash it for us. Size and type are taken from Storage
  on finish, so the row tells the truth
- `id` from the phone (product spec 8: ids made on the device) lets B171's offline outbox ask for
  a fresh link for the same file after the 2 h link ran out
- Hosted check (like B31, B107): after `db-migrate` reaches dev, confirm the migration role may
  insert `storage.buckets` and create policies on `storage.objects`, and that the bucket limits
  refuse a too-big upload
