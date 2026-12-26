# 0027 One base for every connected app, built by us

Status: accepted (Edan, 2026-12-26, with spec 2026-12-26-2100-integration-base)
Date: 2026-12-26

## Context

Businesses will connect their own accounts at many apps: calendars, accounting, payments, phone, messages, reviews. Each needs the same hard
parts: signing in, keeping keys safe, renewing them, tries and limits, messages coming in, and not making things twice.

## Decision

- Module `connections` owns accounts and secrets for every app and knows none by name. An app is one adapter in `integrations/` and one entry
  in the list that `app.ts` gives
- One port per group of apps (calendar, accounting), not per vendor
- Secrets are sealed in the API (AES-256-GCM, key in Secret Manager), tied to the business, person, app and account. The database and its
  backups never hold a readable one
- Work goes through our outbox and queue, one queue item per connected account

## Options not taken

- **A bought service that holds the accounts** (Nango, Merge): saves the sign in code, but our customers' keys and data sit with one more
  company, at a price per connection. Look again at about ten apps
- **Supabase Vault for the secrets**: whoever can read the database as its owner can read them, a restored copy too
- **A table per app**: the renewal, the leaving and the disconnecting would be written again for each, and one would be forgotten
- **An engine with mapping rules**: more to learn and test than plain typed code per app

## Consequences

- Losing `CONNECTIONS_KEY` means every business connects again. Change it by adding a new first key, never by replacing the only one
- We keep the sign in and renewal code right ourselves; the trial against real test accounts checks it
- A leaver's own accounts end with the membership. An account of the business stays, whoever connected it
