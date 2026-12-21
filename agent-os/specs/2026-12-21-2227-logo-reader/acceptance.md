# Acceptance: Logo reader and logo file clean-up (B318)

Each line becomes one test with the same words. Tests are written before code.
Sources: B148 spec `2026-12-21-0730-business-logo` (its Out of scope names this item; its
acceptance lines for the logo link, receipt page and emails hold once the reader is on), ADR 0015
"Fourth allowed use" and the remover's `logos` line, Edan's answer on #574 (option 1).

## Real logo reader (`integrations/storage`)

- [ ] Given the Supabase logo reader with an `sb_secret_` key, when it signs `logos/<b>/<l>` for 300 seconds, then it sends `POST /storage/v1/object/sign/logos/<b>/<l>` with `{ expiresIn: 300 }` and the key as `apikey`, and answers an absolute https link and `expiresAt` 300 seconds ahead
- [ ] Given the Supabase logo reader, when it is asked to sign a path in any bucket but `logos` (`job-media`, `receipts`, `exports`, `imports`), then it throws `StorageRefused` and no request is sent
- [ ] Given the Supabase logo reader, when it is asked for more than 300 seconds, then it throws `StorageRefused` and no request is sent
- [ ] Given the Supabase logo reader, when its object is read, then it has only `on`, `origin` and `signRead` (no upload, put or remove), and every request it sends is a `POST` to `/storage/v1/object/sign/logos/...`
- [ ] Given Storage answers 400, 403 or 404, when the reader signs, then it throws `StorageRefused`; given 5xx, junk or no answer, then it throws `StorageUnavailable`; the message holds no key, path, url or body
- [ ] Given the Supabase logo reader, when it is read, then `on` is true and `origin` is the origin of `SUPABASE_URL`

## Which reader the API gets (`createLogoReader(config)`)

- [ ] Given `STORAGE_PROVIDER=supabase`, `SUPABASE_URL` and an `sb_secret_` `SUPABASE_SECRET_KEY`, when the logo reader is built, then it is the Supabase reader (`on` true)
- [ ] Given `STORAGE_PROVIDER=fake`, or no secret key, or a key that does not start with `sb_secret_`, when the logo reader is built, then it is `off` (as today) in every `APP_ENV`
- [ ] Given `server.ts`, when the app is built, then the logo reader comes from `createLogoReader(config)` and goes only to the files module (the `/logo/{token}` route and the logo link maker), never to other modules, routes or jobs

## Logo link with the reader on (B148 lines, now with the real wiring)

- [ ] Given the reader is on and the business's current logo, when its logo link is opened, then the answer is 302 to a link the reader signed for `logos/<business_id>/<logo_id>` for 300 seconds, with the B148 headers
- [ ] Given the reader is on and the business has a logo, when the receipt page shows, then its CSP `img-src` holds the API origin and the `SUPABASE_URL` origin only
- [ ] Given the reader is on, when a logo link is opened, answered or fails, then the logs hold no secret key, token, logo link or signed link

## What is stale (`files.stale_files`)

- [ ] Given a logo `replaced` 2 days ago, one `removed` 2 days ago, and one replaced 1 hour ago, when `files.stale_files` runs, then only the two 2-day ones are answered, in bucket `logos` at `<business_id>/<logo_id>` with their `logo_id`
- [ ] Given a `pending` logo started 2 days ago and one started 1 hour ago, when `files.stale_files` runs, then only the 2-day one is answered (abandoned upload)
- [ ] Given the business's `ready` logo started 400 days ago, when `files.stale_files` runs, then it is never answered
- [ ] Given a logo already marked `file_removed_at`, when `files.stale_files` runs, then it is not answered
- [ ] Given stale logos of business B, when `files.stale_files` runs for business A, then none of B's are answered
- [ ] Given the B174 stale files, when `files.stale_files` runs, then they are answered as before, with `logo_id` null

## Handler (`files.clean_storage`)

- [ ] Given stale logos, when the item runs, then the remover gets one `remove` for bucket `logos` with exactly their paths
- [ ] Given `remove` of logos succeeds, when the item runs, then each logo row gets `file_removed_at`, and an abandoned `pending` row also becomes `removed` with `ended_at`
- [ ] Given `remove` fails, when the item runs, then no logo row is marked and the queue retries the item
- [ ] Given a `logos` file with no `logo_id`, or whose path is not exactly `<businessId>/<logoId>`, when the item runs, then it is never passed to `remove`, not marked, and counted as skipped with no path in the log
- [ ] Given the item ran, when it runs again, then `remove` is not called for the same logos

## Permissions

- [ ] Given the `authenticated` or `service_role` role, when it calls `files.mark_logos_removed` or the new `files.stale_files`, then it is refused
- [ ] Given logo ids of business B, when `files.mark_logos_removed` runs for business A, then no row of B changes
- [ ] Given the `ready` logo, a logo replaced 1 hour ago and a pending one started 1 hour ago, when `files.mark_logos_removed` runs with their ids, then none of them change
- [ ] Given `files.mark_logos_removed` changed 3 logo rows, then `audit.log` has one `files.logo.file_removed` row per changed row (status before and after, no file name or path), and none for rows it did not change
- [ ] Given a member of business A, when they select `files.business_logos`, then `file_removed_at` changes nothing they see in the logo answers (`files.logo_of` answers as before)

## Out of scope

- An anon read policy on `logos` (rejected in ADR 0015) or any other use of the logo reader
- Logo objects with no row: Storage RLS only lets an upload in at a pending row's path, so there
  are none to find; if that rule ever changes, a stale-object branch like `job-media`'s is a new item
- Resizing, caching or a CDN for logos, a receipt PDF, a phone screen for logos (as B148)
- Hosted Storage limits and key rotation drills: the B31 hosted checklist (ADR 0015 Consequences)
