# Acceptance: help and the email limit say what happens

Each line becomes one test with the same words.

## What goes with feedback (`help.test.ts`, web `help-page.dom.test.tsx`) (B493)

- [x] Given the phone's Send feedback form is open, then "Your app version and phone model go with it." shows before anything is sent
- [x] Given web Help, then "Your app version and browser details go with it." shows with the feedback field and is its description for a screen reader

## Terms and Privacy on the phone (`help-legal.test.ts`) (B493)

- [x] Given the phone can't open the address, when Terms is tapped, then "We couldn't open it. Go to https://api.example.com/terms." shows and is read aloud; the same for Privacy with its own address
- [x] Given that line shows, when a row is tapped again and opens, then the line is gone
- [x] Given a row that opens, then no line shows

## Stronger tests (B493)

- [x] Given the phone's Me tab, when Help is pressed, then the phone goes to `/help` (`me-screen.test.ts` has it, B354)
- [x] Given the phone's Help, when Back is pressed, then it goes back once
- [x] Given an owner on web `/settings/account`, when the Help tab is pressed, then the address is `/settings/help`, the help page shows and Help is the only current tab
- [x] Given that owner, when the browser goes back, then My account shows again with its own tab current

## The wait in a refusal (`packages/shared/src/contract/client.test.ts`) (B647)

- [x] Given a refusal with `Retry-After: 600`, then the result has `retryAfterSeconds` 600, beside its status and error
- [x] Given a refusal with no `Retry-After`, or one that is empty, 0, negative, not whole or a date, then the result has no `retryAfterSeconds`

## Email changes on the phone (`login-security-edits.test.ts`) (B647)

- [x] Given it is Dec 25, 3:19:30 PM on the phone and the API answers 429 with a wait of 24 hours, when an email change is asked for, then "Too many tries. Try again on Dec 26 at 3:20 PM." shows and the new email is kept
- [x] Given the same answer to "Send a new code", then the same line shows on the code page and the typed digits stay
- [x] Given a wait that ends on a whole minute, then that minute shows, not the next one
- [x] Given a 429 `rate_limited` with no wait, then "Too many tries. Wait a few minutes, then try again." shows as before
- [x] Given a `resend_too_soon` answer, then its own words show as before

## Permissions

- [x] Given a tech with no owner business on the web, when they open `/settings/help` in the real router, then "use the phone app" shows, and no Help tab, question or feedback field
- [x] (kept) Given a tech on the phone, then Help opens and they can send feedback
- [x] (kept) Given a wrong current password, then the password error shows and no wait: the API checks it before the limit

An email change is the caller's own login, so nothing here depends on a business.

## Out of scope

- A line on the web when Terms or Privacy fails: the browser shows it (`shape.md`, part 2)
- A time in the words of other limits (feedback, invites, estimates, account delete)
- Changing the login email on the web
- Help in the v4 look: B643
