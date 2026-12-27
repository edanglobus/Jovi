# 0025 Who may open the admin page

Status: accepted (Edan, 2026-12-25: people added by hand in Supabase, as recommended)
Date: 2026-12-25

## Context

Paid features need a page that changes any business (spec 2026-12-25-2350-paid-features). Until now nothing in the app
reaches across businesses: RLS and `platform.can()` start from a person's own businesses. This page is the first way
around that wall, so a stolen admin login must not be enough, and the page must not become a way to read customers.

## Decision

- Admins are rows in `platform.admins`, added only by hand in the Supabase SQL editor. Not a role, not a permission key, not in the token
- Every admin call also needs a 2-step code (TOTP, Supabase Auth, free) at most 12 hours old: `aal2` and the time of the code in the token
- The code is set up before the row is added, on two devices
- The API checks both, and the database functions check both again. Everyone else gets 404
- The functions answer the business's name, its owner's name and email (to know who asked and to write back), plan, usage and changes. No tech, customer, job or money, and no "log in as"
- Each write needs a reason, adds an append-only row and emails all admins

## Options not taken

- **A separate admin app behind Google login**: the strongest wall, but a second app, deploy and login to keep. Worth it with a support team
- **No page, SQL by hand**: free, but easy to get wrong, no history, and not possible from a phone at night
- **An `admin` permission in a role**: roles belong to a business and an owner's tools edit them. One bug there would open every business

## Consequences

- Losing both devices means a trip to the Supabase dashboard. That account is then the real master key: it needs its own 2-step code
- A code is per session, so a new log in asks again
- If the spike (B680) shows that a session the API made can't reach `aal2`, this ADR is written again before any admin route exists

## Spike result (B680, 2026-12-26)

It works on a local Supabase Auth, so the decision stands (`specs/2026-12-26-2140-admin-door`, also what is still to check on hosted). Two details:

- The database does not trust the token's copy: it reads the code's time, the session and the device from Auth's own tables
- Entering a code logs that person out everywhere they have no code, so an admin uses a login of their own, with no business
