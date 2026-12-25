# Shape: an invite link always opens, and can be pasted

Asked by Edan on 2026-12-25: "check that also the invite of a tech is working, both for a tech with
an account and a tech without an account." The server side worked for both. These did not:

- **App already open**: the Invitation screen read the link with `useURL`, which only gives the link
  that _started_ the app or one that comes while the screen is up. A link tapped with the app in the
  background came before the screen, so a good invite said "no longer works". Now `useLinkingURL`,
  which keeps the last link
- **Two links in a row**: both shared one cache key, so the second showed the first one's business
- **The owner tries their own link**: it was used up, and the tech got "no longer works". Now a join
  by someone already on the team changes nothing, and the link stays good
- **No way in without a tap**: Expo Go can't open `jovi://`, and a link read on a computer can't
  either. Now the link, or the whole message, can be pasted: Join a team in Me, and on Today for a
  person in no business (it said "Coming soon")

## Choices (Claude's, easy to change)

- Words follow the approved web screen `design/v4/tech-accounts/web-create-account.png` (Join a team)
- Pasting is its own state of `/join` (`?paste=1`): the phone keeps the last link, so without it an
  old link would open again
- Security is as before: the pasted token stays in the screen's memory, never in a route or a key

## Out of scope

Joining in the browser (B430), verified links (B315).
