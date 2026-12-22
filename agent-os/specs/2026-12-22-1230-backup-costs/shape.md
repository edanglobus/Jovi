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
- Each night a copy whose file is gone from Storage gets a mark (Google's `customTime`, the time of
  that run). The bucket deletes a copy 80 days after its mark, never one without a mark
- A marked copy whose file is there again gets a fresh mark each night, because a mark can't be
  taken off. So a wrong mark heals on the next good run
- An empty file list with 100 or more unmarked copies fails the run: more likely a fault than a clean-up
- The files job may now also read and edit objects under `files/` (`storage.legacyObjectOwner` with a
  prefix condition). It still can't delete or replace one. It reads the same photos from Storage already
- B231 holds: marked within a day, 80 days, 7 days soft delete = 88 days

## Database: interval per environment

`backup.database_schedule` in `envs/<env>.tfvars`. Dev: none, the daily backup is enough for test data.
Prod: every 6 hours from day one (Edan, 2026-12-22), so at most 6 hours of work are at risk. The daily
and before-release backups stay. The job and folder are called `frequent` (were `hourly`, never live).

Later, point-in-time recovery (B406): at 100 GB of backup download a month or 20 businesses, whichever
comes first. The size counts first: Supabase includes 250 GB a month, and with its spend cap on, more
is blocked, not billed.

## Out of scope

Point-in-time recovery (B406), alerts (B403).
