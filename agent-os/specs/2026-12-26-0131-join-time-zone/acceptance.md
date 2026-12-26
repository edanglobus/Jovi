# Acceptance: the join page's last day in the business's time zone

Each line becomes one test with the same words. Tests are written before code.

## Invite preview (database, API)

- [ ] Given a live invite token, when the preview is asked, then the answer is the business name, the invited name, the end and the business's time zone, and no phone, percent, inviter or invite id
- [ ] Given a business that changed its time zone after the invite was made, when the preview is asked, then the answer has the new zone

## Contract

- [ ] Given an invite answer with no time zone (an older API) or a zone the device does not know, when the app reads it, then the zone is null and the names and the end stay
- [ ] Given the API's answer, when it has no time zone, then the contract refuses it

## Join page

- [ ] Given a link that ends at 11 PM on December 29 in the business's zone, when it opens in a browser in Tokyo or Los Angeles, then it reads "This link works once, until Dec 29."
- [ ] Given an invite answer with no time zone, when the page opens, then the day shows in the browser's zone and the rest of the page stays

## Permissions

- [ ] Given a used, expired, replaced, canceled or unknown token or a deleted business, when the preview is asked, then the answer is one 404 `invite_not_found` with no time zone
- [ ] Given business A in Chicago and business B in New York, when each one's token is previewed, then each answer has its own business's zone
- [ ] Given the `anon` or `authenticated` role, when it calls `identity.preview_invite` directly, then it is refused (pinned by `invite_join_no_phone.sql`)

## Out of scope

- The phone: its join screens show no date
- Showing the hour or the zone's name on the page
- The invite email: it has no date
