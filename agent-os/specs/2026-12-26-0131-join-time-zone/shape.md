# The join page says the link's last day in the business's time zone

Backlog: B695 (left over from #917, which did the owner's side)

## What

The web page behind an invite link (`/join`) says "This link works once, until Dec 29." It counts the day in the
browser's zone, so late in the evening the tech can read another day than the owner. The page has no login, so it
can't ask for the zone. The public invite answer now carries it.

## Contract

`POST /auth/invites/preview` (`previewInvite`, public, no new route or error):

- Answer: `invite` gets `timeZone`, the business's IANA name ("America/Chicago"), always sent
- `reads` (what our apps take): a zone that is missing (older API) or not known to the browser reads as `null`, and
  the rest of the answer stays
- Older apps drop the field they don't know. Nothing breaks, no `/v2`

## Is the zone fine in a public answer?

Yes. It is sent only for a live invite token, a long random secret that already shows the business's name. A dead or
guessed token gets the same 404 as before, and the limit of 30 per address in 15 minutes stays. The zone says a wide
region: no address, phone, percent or inviter.

## Database

Migration `20261226200000`: `create or replace` of `identity.preview_invite`, adding `time_zone` from the business row
it already joins. Same signature, rights and `where`. No table changes. The migration runs before the API deploy, and
the API in between drops the extra key.

## Web

`/join` shows the day with `formatDate` (`show: "monthDay"`) from `@jovi/shared`, in `invite.timeZone`. Same words,
same format ("Dec 29"), no zone name.

Autopilot default (Edan can change): with no zone the day shows in the browser's zone, as today and as Team does when
its zone read fails (B603).

## Phone

No change. Its Invitation screen and Join sheet show no date, and the owner's invite panel has used the business's zone
since the phone team invites (B480). It reads the same route, so it gets the field and ignores it.
