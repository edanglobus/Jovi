# 0023 Techs use the web app too

Status: accepted (Edan, 2026-12-22); built after the pilot
Date: 2026-12-22
Supersedes part of: 0016 (the "owners only" line)

## Context

ADR 0016 made the web owners only. Edan asked on 2026-12-22 for techs to have an account like an
owner's, on the web, and said the same day that web and phone should match. One login can already own
a business and be a tech in others (ADR 0010), and the API already answers a tech for their own work.

## Decision

- `apps/web` serves techs too, in the same app and shell, under `/work`
- Owner pages and work pages are two groups in one sidebar, shown by the person's actions. No
  business or mode switcher (ADR 0010 stays)
- A tech gets on the web only what the phone gives them. One new action for both, `job.add_own`: add a
  job for a business they work for, only for themselves (Edan, same day)
- Changes only the "Owners only; techs use the phone app" line of ADR 0016

## Consequences

- Work screens are built twice, phone and web, as owner screens are
- The phone stays the field tool: offline, GPS and push are not on the web
