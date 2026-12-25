# Acceptance: invite dates in the business's zone, and two gaps after a refusal (B603, B605)

Each line becomes one test with the same words. "Pin" is green before and after. Where a line comes from: (phone)
`2026-12-23-1434-phone-team-invites`, (B465) `2026-12-24-0730-web-customers-come-back`, (B566) `2026-12-24-1100-web-no-business`.

## Invite dates (B603)

The business is in Chicago. The test's browser is in another zone, where the day differs.

- [x] Given a link that ends at 11 PM on December 29 in the business's zone, when the invite is ready, then it reads "Waiting to join · works until Dec 29" (phone)
- [x] Given a waiting invite sent and ending late in the evening of the business, when it opens on Team, then "Invited by" and "The link works until" both say the business's days (phone)
- [x] Given an expired invite, when it opens, then "The link expired on" says the business's day (phone)
- [x] Given setup's invite step, when the invite is ready, then its date is the business's day too
- [x] Given the zone is still being read, when a waiting invite opens, then no date shows, its form is there and can be sent; when the zone comes, then the line shows
- [x] Given the zone's read fails or is refused, then the dates show in the browser's zone and the panel stays open (phone)
- [x] Given business A in Chicago and B in New York, when B is picked, then B's invite has B's day, never A's
- [x] Pin: given any zone, then "7 days left", "1 day left" and "Email, expired" stay as they are

## After a refusal on Insights (B605)

- [x] Given a queued export that is ready, when another read of the business is refused, then "Building your Excel file" stays gone, Export to Excel stays on and the export is not asked again
- [x] Given a queued export still building, when another read is refused, then it is asked at its next turn, not at once, and its end still shows
- [x] Given a card's first answer is on its way, when another read of the business is refused and that answer then lands, then its names and amounts never show, and it is asked again once (B465)
- [x] Given that second ask is answered, then the card shows it
- [x] Given that second ask is refused or fails, then the card says so with no name or amount
- [x] Given a card's reload was replaced after another read's refusal and its newer ask is answered, when its old ask is then refused, then its name leaves the screen, and it is asked once more, not in a loop
- [x] Given that card left the screen, when its answer lands, then it is not asked again, and the answer doesn't show when the card is back
- [x] Given business B's answer is on its way, when a read of A is refused, then B's answer shows and is not asked again
- [x] Given every read is refused at the same moment, on first load and on a reload, then nothing is asked in a loop (B465)
- [x] Pin: given the queued export's own read is refused, then it is not asked again and the banner says "Export didn't finish" (B566)

## Permissions

- [x] Given `permission_denied`, `not_found` or `no_business` as the refusal, then the late answer is dropped the same way (B566)
- [x] Pin: given no `team.manage`, then no invite and no zone is asked for one

## Out of scope

- The web bell's empty panel (B331): no design, see `shape.md`. The phone parts of B331 stay open too
- `/join`'s "works until": a visitor with no login; the preview has no zone, so it needs a contract change
- Reads outside Insights: there each read has its own refusal (B566)
- Team's own code and rows B620 to B629 (issue 914)
