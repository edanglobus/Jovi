# Shape: a time limit on file uploads and Supabase log in calls (B696)

Approved sources: the B696 backlog row; `../2026-12-25-1831-time-limit-and-offline/` (B604, #918), which put a limit on every
API call and left these two out. No new route, contract, table, permission or look.

## Today

- A file goes straight to Storage, outside the API client: the close photo and the logo on the web, the photos on the phone.
  A hung one waits for ever: the web's button stays busy, the phone's round never ends. Only the logo in Set up has a limit (20 s)
- Phone: no Supabase call has a limit. A hung refresh holds the app's opening and every API call's token
- Web: log in, refresh, user and log out have 10 s, but only until the answer starts. A body that never comes still hangs, and a
  late request is not stopped

## Uploads

- The limit grows with the file: `uploadLimitMs(bytes)` in `@jovi/shared`, 35 s and 1 s more for each 8 KB. `fetch` does not
  say how much went out, so "still moving" can't be seen; 8 KB a second (64 kbit/s) is slower than a throttled phone plan.
  A usual 500 KB photo gets about 97 s, the biggest logo (2 MB) about 5 minutes, the biggest photo (5 MB) 11
- Too late: the request is stopped, and it ends as with no network
- Trying again is safe, also when the file did land: the photo has the same id, and Storage's "already there" counts as sent.
  The logo is never finished, so the old one stays
- The logo in Set up keeps its own 20 s for all its steps

| Where            | What the person sees                                                                          |
| ---------------- | --------------------------------------------------------------------------------------------- |
| Web, close photo | "Couldn't send the photo. The job isn't closed. Try again, or remove the photo..." (as today) |
| Web, logo        | "The logo did not upload. Try again." (as today)                                              |
| Phone, any photo | Nothing new: it waits, and the next round sends it with a fresh link                          |

## Supabase calls

- Every call has a limit, for the answer and its body: 10 s on the web (as today), 30 s on the phone, which is often on a bad cell line.
  30 s ends before the 35 s an API call waits for its token
- A call that ends this way is "no network" for Supabase's client (status 0, "try again"). So a refresh keeps the saved session and
  is tried again, and a code is never called wrong. The old refresh token still works when only the answer was lost
- Opening the phone app with a dead line: after the limit it goes on as with no network today, with the session still saved

## Words

Log in: "We couldn't log you in. Try again." on both (as today), never the wrong password line.

Create account and reset password have two steps: the API takes the code, then the session is kept here. When only the second fails,
"We couldn't create your account. Try again." is not true, and the code is used up, so trying again can't work. New, on both apps:

> Your password is saved, but we couldn't log you in. Go back and log in with it.

`finish` in `packages/shared/src/auth/email-login.ts` answers `log_in_next` for it.

## Decisions (Autopilot default, Edan can change)

- 8 KB a second and 35 s for uploads; 30 s for the phone's Supabase calls
- The new line above

## Not in this spec

- A progress bar, or a limit that watches progress (needs another way to upload)
- Sign up or reset whose API answer itself was lost: it still says "Try again"
- Realtime and file downloads

## Touches

`packages/shared/src` (`within-limit.ts`, `auth/email-login.ts`, `index.ts`), web `features/auth`, `features/jobs/finished-photo.ts`,
`features/ui/business-logo.ts`, phone `features/auth`, `features/photos`, `i18n/en.ts` of both. No DB tables.
