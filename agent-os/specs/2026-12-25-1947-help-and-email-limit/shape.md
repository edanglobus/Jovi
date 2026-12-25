# Shape: help and the email limit say what happens

Rows: B493 (reviews of #735) and B647 (left out of `../2026-12-24-0641-email-change-limit/`). No new route,
table, permission or package.

## 1. What goes with feedback (B493, phone and web)

The app version and the device already go with it. The person is told before Send, in the field's own `hint`:

| Where | Words                                              |
| ----- | -------------------------------------------------- |
| Phone | "Your app version and phone model go with it."     |
| Web   | "Your app version and browser details go with it." |

An error takes the hint's place, as in every field. What is sent does not change.

## 2. Terms or Privacy fails to open (B493, phone only)

Today a tap that opens nothing says nothing (`HelpScreen` swallows the error). Now one line shows under the About
card, red and read aloud: "We couldn't open it. Go to {address}.", with the full address of that page. The next tap
on either row clears it first. The step lives in `help.ts` beside `emailUs`: `openLegal(url)`, and `view().legalFailed`.

- The phone only knows that no app opened the address. A page that opens and then doesn't load is the browser's to show
- The web has plain links in a new tab: the browser itself says when a page fails, and the page can't know

## 3. Stronger tests (B493, tests only)

Today's tests read source text or call `gateFor` alone. The new ones press the real thing. They should pass at once;
each is checked by breaking the code for a moment.

- Phone: the Me route and the Help route drawn with `apps/mobile/test/screen.fake.ts`
- Web: the real router and its root guard, as `apps/web/src/session-end.dom.test.tsx` does, in a new file beside it
  (`apps/web/src/help-ways.dom.test.tsx`): a feature may not import the router

## 4. When an email change is possible again (B647, phone only)

`POST /v1/me/email` answers the 6th change in 24 hours with 429 `rate_limited` and `Retry-After` in seconds. Its other
429s (address, IP, day cap) carry no `Retry-After`. The client drops the header today, so the phone says "Wait a few
minutes" for up to a day.

- **Shared**: a refused `ApiResult` gets `retryAfterSeconds?: number`, read in `packages/shared/src/contract/client.ts` from
  `Retry-After`. Only a whole number above 0 counts; an HTTP date or anything else is left out. `ApiResponse.headers`
  is optional (only `get`), so today's fakes still fit
- **Phone**: with a number, "Too many tries. Try again on Dec 26 at 3:20 PM.": now plus the wait, **rounded up** to the
  minute (never too early), in the phone's own time zone. Without one, today's words stay
- Both places that ask for a code: Change email and "Send a new code". `resend_too_soon` keeps its own words
- The words name no reason, so they stay true if another limit of this route sends the header later
- The web can't change the login email, so it has nothing to say. It gets the number through the shared client if a
  page needs it

### Contract

No change: the header is already in the route's 429 text.

## Autopilot defaults (small, easy to change)

- The words above, and a date with a time instead of a countdown

## Cost on the phone

About 22 KB are left under `apps/mobile/bundle-limit.json`. This adds four texts and a few lines, no import that isn't in
the bundle yet (`formatDate` and `formatTime` are). Expected: under 2 KB. The limit is not raised.

## Overlap

#918 (open) rewrites the same lines of `contract/client.ts`. If it merges first, merge `pre-develop` in and add the header
where it builds the refusal. If this merges first, #918 takes these lines in. `i18n/en.ts` gets lines beside `me.help.*`, `me.login.edit.*` and
`settings.help.*` only.

## Touches

`apps/mobile/src/features/help`, `apps/mobile/src/features/me`, `apps/mobile/test`, `apps/web/src/features/settings`,
`apps/web/src/help-ways.dom.test.tsx`, `packages/shared/src/contract/client.ts`, `i18n/en.ts` of both apps. Tables: none.
