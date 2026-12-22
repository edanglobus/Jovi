# Shape: Keep backup costs low

Backlog: B182 (follow-up), B406. Builds on `2026-12-22-1935-off-site-backups`.

## Problem

Edan (2026-12-22) asked if old backups are deleted, "because in the future we can get to high cost".
They are, by age, but two parts grow faster than the business: photos are copied in full each month
(about three sets at any time, downloaded again each time), and the whole database is downloaded
every hour.

## Photos: one copy

- Name `files/<bucket>/<path>@<changed at>`: each version of a file is downloaded and stored once
- Storage class Coldline (about a fifth of the price; made for copies that are almost never read)
- Each night the files job lists the copies whose file is gone from Storage (`marks/<time>.json`). Two
  hours later the `marks` job gives those a mark (Google's `customTime`, the time of that run). The
  bucket deletes a copy 75 days after its mark, never one without a mark
- A marked copy whose file is there again gets a fresh mark each night, because a mark can't be
  taken off. So a wrong mark heals on the next good run
- 20 or more gone in one night and at least half of all, or simply all: no list, the run fails. After a look a
  person can allow it (`MANY_GONE_OK=yes`)
- **Why a job apart**: Google lets a mark be in the past, and a past mark means an early delete. So the
  only identity that can mark (`storage.legacyObjectOwner`, only under `files/`) has no Supabase key, no
  password. It can read the list and photo copies; it can't delete, replace or create. The files job
  stays create-only. Each job may add only to its own folders, so only the files job can leave a list,
  and a list dated in the future does not count
- Accepted: a stolen files identity could list every copy. The marks get that day's time, so there are
  75 days to notice, and the next good list renews them
- Left over: a role with only the right to mark needs a bootstrap run on Edan's PC, so it joins B403
- B231 holds: marked within a day, 75 days, 7 days soft delete, a late clean-up: 84 days, with room for
  missed nights

## Database: interval per environment

`backup.database_schedule` in `envs/<env>.tfvars`. Dev: none, the daily backup is enough for test data.
Prod: every 6 hours from day one (Edan, 2026-12-22), so at most 6 hours of work are at risk. The daily
and before-release backups stay. The job and folder are called `frequent` (were `hourly`, on dev for a day).

Later, point-in-time recovery (B406): at 100 GB of backup download a month or 20 businesses, whichever
comes first. The size counts first: Supabase includes 250 GB a month, and with its spend cap on, more
is blocked, not billed, and that stops the app too. So the daily backup measures it: database size times
the backups of the last 30 days, a warning in the log from 50 GB. B403 turns that into an email.

## Out of scope

Point-in-time recovery (B406), alerts (B403).
