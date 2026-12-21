# Acceptance: Close photo on past job (B314)

Each line becomes one test with the same words. Tests are written before code. API lines: route
tests with fakes (`files.routes.test.ts`) and real Postgres (`files.routes.db.test.ts`); app
lines: pure TS (vitest) plus `*.dom.test.tsx` on web. Sources: product spec 1, F4, F12, 8, 8.6;
designs 268:9504, 268:9584, 268:9666, 269:13625, 269:13899.

## API: getJobClosePhoto

- [ ] Given a done job with a ready close photo, when the owner asks for its close photo, then the answer is 200 with the attachment id, a signed url, `expiresAt` 300 s ahead, `takenAt` and the tech's name in `takenBy`
- [ ] Given a done job with no photo, when the owner asks, then the answer is 200 with `photo: null`
- [ ] Given a job whose only photo is still pending (never finished) or deleted, when the owner asks, then the answer is 200 with `photo: null`
- [ ] Given a job with two ready photos, when the owner asks, then the newest one is answered
- [ ] Given a job with a ready receipt file and no photo, when the owner asks, then the answer is 200 with `photo: null`
- [ ] Given the tech who took the photo is no longer a member, when the owner asks, then `takenBy` is null and the photo is still answered
- [ ] Given the same photo, when the owner asks twice, then each answer carries a newly signed link
- [ ] Given Storage can't be reached, when the owner asks, then the answer is 503 `storage_unavailable` and no url is in the body or the log
- [ ] Given Storage refuses to sign, when the owner asks, then the answer is 404 `not_found` and a warning is logged with the step and status only

## Phone: Past job (owner)

- [ ] Given the owner's Month detail, when they tap a done job, then Past job opens for that job and business
- [ ] Given the owner's Month detail, when they tap a canceled job, then nothing opens, as before
- [ ] Given a tech's Month detail, when they tap a done job, then nothing opens
- [ ] Given a done job closed Nov 30 by Dani, when Past job shows, then the header reads "Nov 30 · closed by Dani", the title "AC service call #1042" and the read-only note shows
- [ ] Given the job detail is loading or fails, when Past job shows, then the loading or error card shows with Try again
- [ ] Given a close photo taken at 15:18 in the business zone by Dani, when Past job shows, then the card reads "Close photo", "Taken by Dani at close · 3:18 PM" and "Tap to see it full size"
- [ ] Given `takenBy` is null, when the card shows, then it reads "Taken at close · 3:18 PM"
- [ ] Given the answer is `photo: null`, when Past job shows, then there is no Close photo card
- [ ] Given the photo is loading, when the card shows, then the gray box shows with no text and no Try again
- [ ] Given the image fails to load (link expired or no signal), when the card shows, then the gray box reads "Photo didn't load" with "Try again"
- [ ] Given the close photo call fails (503 or no network), when the card shows, then it reads "Photo didn't load" with "Try again"
- [ ] Given "Photo didn't load", when the owner taps Try again, then the API is asked again and a new link is shown
- [ ] Given Past job is left and opened again, when the card shows, then a new link is asked for (no link is kept in the cache)
- [ ] Given the card shows the photo, when the owner taps it, then full size opens with the same link, "Close", the title "AC service call #1042", the caption "Close photo · Dani · Nov 30, 3:18 PM" and "Pinch to zoom"
- [ ] Given full size, when the owner pinches, then the zoom stays between 1x and 4x
- [ ] Given full size, when the owner taps Close, then Past job shows again

## Web: Job drawer (owner)

- [ ] Given a done job with a close photo, when the drawer opens, then a Close photo card shows under Money with "Taken by Dani at close · 3:18 PM", the photo and "Click to open full size"
- [ ] Given a done job with no close photo, when the drawer opens, then there is no Close photo card
- [ ] Given an open or canceled job, when the drawer opens, then the close photo is not asked for and no card shows
- [ ] Given the image fails or the call fails, when the card shows, then it reads "Photo didn't load" with "Try again", and Try again asks the API for a new link
- [ ] Given the drawer is closed and opened again, when the card shows, then a new link is asked for
- [ ] Given the card shows the photo, when the owner clicks it, then the overlay opens over the page with "AC service call · #1042", "Close", the photo and "Close photo · Dani · Nov 30, 3:18 PM · Esc to close"
- [ ] Given the overlay is open, when the owner presses Esc or clicks Close, then the overlay closes, the drawer stays open and focus returns to the photo

## Permissions

- [ ] Given an owner of business A, when they ask for a close photo of a business B job, then the answer is 404 `not_found`
- [ ] Given a caller who is not a member of the business, when they ask, then the answer is 404 `not_found`
- [ ] Given the tech who closed the job, when they ask for its close photo after the close, then the answer is 404 `not_found` (B170: a tech reads files only of an active own job)
- [ ] Given a tech, when they ask for the close photo of another tech's job, then the answer is 404 `not_found`
- [ ] Given a member whose `job.view_all` was turned off after the token was issued, when they ask, then the answer is 404 `not_found` (checked live)
- [ ] Given no such job, or a deleted job, when the owner asks, then the answer is 404 `not_found`
- [ ] Given no sign-in, when anyone asks, then the answer is 401 `not_signed_in`

## Out of scope

- The rest of the phone Past job screen (73:4165): Money split card, parts, receipt download
  button and Timeline. A later row; needs the closed split on the phone
- Opening done jobs from the owner's phone Jobs list (it keeps opening nothing)
- A tech seeing their own close photo after the close (B170 rule: files of active own jobs only;
  changing it is a product call)
- More than one photo per job, before/after photos, deleting a close photo
- Pinch zoom on the web overlay (design shows none)
- A "close" mark on the file row; the newest ready photo is the close photo
