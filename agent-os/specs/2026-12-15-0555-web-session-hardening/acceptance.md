# Acceptance: web session hardening (B163)

Source: backlog row B163; the approved B118 spec `2026-12-15-0135-web-stay-logged-in` (Design 7:
"a failed one, 503 or network, retries in 30 s"; "Refresh on open that fails (503, network)
shows log in but is not kept"; 401 lines "a failed one (503, 429, network) ... keeps the
session"; "Test gap" and "Notes for B107"); product-spec 8.6 (rotating refresh token). Each line
is one `web-session` test (feature door, real supabase-js adapter, stubbed fetch, fake clock);
the stub gains a `"network"` answer that makes fetch throw.

## 429 and network on refresh (web)

- [ ] Given a remembered session, when a timed refresh answers 429 `rate_limited`, then it is tried again in 30 s and the person stays signed in
- [ ] Given a remembered session, when a timed refresh fails on the network (fetch throws), then it is tried again in 30 s, the person stays signed in and no error escapes the timer
- [ ] Given no tab session, when the web opens and `refreshWebSession` answers 429, then the log in page shows and the answer is not kept (a read after 30 s asks again)
- [ ] Given no tab session, when the web opens and `refreshWebSession` fails on the network, then the log in page shows, `sessionStore.start()` does not throw and the answer is not kept (a read after 30 s asks again)
- [ ] Given a remembered session, when the API answers 401 and that one refresh answers 429, then the first 401 is answered, the session is kept and `endWebSession` is not called
- [ ] Given a remembered session, when the API answers 401 and that one refresh fails on the network, then the first 401 is answered, the session is kept and `endWebSession` is not called
- [ ] Given a remembered session, when Log out answers 429 or fails on the network, then the person stays signed in and Log out rejects (the page shows the retry error, as for 503)
- [ ] Given the box is on, when `startWebSession` answers 429 or fails on the network, then the person is still signed in, tab-only as with the box off

## 30 s backoff on open (web)

- [ ] Given no tab session and the refresh on open failed (503), when the session is read again within 30 s, then `refreshWebSession` is not called and no one is signed in
- [ ] Given no tab session and the refresh on open failed (503), when the session is read again 30 s after the failure, then `refreshWebSession` is called once more and a 200 signs the person in (replaces B118's "the next session read asks again")
- [ ] Given the refresh on open failed and 30 s passed, when several session reads come at once, then `refreshWebSession` is called once
- [ ] Given no tab session, when the refresh on open answers 422, then later reads never ask again, also after 30 s (B118 rule kept)

## GoTrue hand check (not code, not CI)

- The eight checks in `shape.md` "The GoTrue hand check" are done by Edan or the B107 item on
  `supabase start` and on the hosted dev project before `EXPO_PUBLIC_WEB_STAY_LOGGED_IN=on`.
  Autopilot never runs them (no hosted database access). The result goes in the B107 PR body

## Permissions

- No route, table or permission changes. The `/auth/web-session/*` routes stay public with
  `noBusinessCheck` (B118); owner vs tech on the web stays display only. Business A vs B: no
  business data is read or written by this change

## Out of scope

- Running the GoTrue hand check; a CI job on `supabase start`
- Any API change (GoTrue 429 and network already map to 503 in B118's adapter and route tests)
- A "could not reach the server" message on the log in page; growing backoff; `Retry-After`
