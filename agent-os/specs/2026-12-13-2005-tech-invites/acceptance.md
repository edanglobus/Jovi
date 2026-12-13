# Acceptance: Tech invites API (B08)

Sources: `reference/v0-acceptance.md` F18 ("A tech who was not invited cannot join the business.
An expired invite (7 days) is rejected with a clear message"), `reference/product-spec.md` F18
(invite techs by phone), 6 (techs with name, phone, percent), 8.6 ("Techs join only by owner
invite tied to their phone, expires in 7 days"; owner manages techs and split percents; deny by
default), spec `2026-12-13-0840-login` (invite tokens random, work once, 7 days; join only when
the invited phone equals the verified auth phone; nothing about the business for a bad link).
Database lines become pgTAP in `supabase/tests/tech_invites.sql`; API lines become vitest in
`apps/api/src/modules/identity/`.

## Database

- [ ] Given an owner, when they invite a phone, then an invite is saved for 7 days with the phone, name, tech percent and a hash of the token, never the token
- [ ] Given no tech percent, when an owner invites a phone, then the invite takes the business default tech percent
- [ ] Given an open invite for a phone, when the owner invites the same phone again, then the old invite stops working and only the new one is open
- [ ] Given a phone that is already an active member, when the owner invites it, then the answer is already member and nothing is saved
- [ ] Given a tech of the business, when they invite a phone, then the database rejects it
- [ ] Given an owner of another business, when they invite a phone into this one, then the database rejects it
- [ ] Given an invite for the caller's verified phone, when they join with its token, then they are an active technician of the business with the invite's percent and the invite is used
- [ ] Given a person with no identity user yet, when they join, then their identity user is saved with their verified phone and the invite's name
- [ ] Given an invite the caller already used, when they join with it again, then the answer is the same business and nothing changes
- [ ] Given an invite used by someone else, when another person joins with it, then the answer is expired and nothing is saved
- [ ] Given an invite older than 7 days, when the invited person joins, then the answer is expired and no membership is added
- [ ] Given an invite for phone A, when a person with verified phone B joins with its token, then the answer is not found and no membership is added
- [ ] Given a token that matches no invite, when someone joins with it, then the answer is not found
- [ ] Given a person without a verified phone, when they join, then the answer is not found and nothing is saved
- [ ] Given a signed-in person with no invite, when they add their own membership to a business, then the database rejects it
- [ ] Given the invite functions, when their grants are checked, then only the API role can run them
- [ ] Given invites, when signed-in users read the table, then they can't (only the API reads it)
- [ ] Given an owner who invites a phone, when the audit log is read, then the invite row names them and keeps no phone, name or token hash value

## API

- [ ] Given an owner, when they post an invite with a phone typed as "(555) 123-4567", then they get 201 with the invite (phone "+15551234567", expiry in 7 days) and a token
- [ ] Given two invites, when their tokens are compared, then they are random, long and different
- [ ] Given a phone that is not a phone, or a percent above 100, when the invite is posted, then the answer is 400
- [ ] Given a tech, when they post an invite, then the answer is 403
- [ ] Given a business the caller is not in, when they post an invite for it, then the answer is 404
- [ ] Given a phone that is already an active member, when the invite is posted, then the answer is 409 already_member
- [ ] Given the invited person, when they post the token to join, then they get 200 with the business
- [ ] Given an expired or used invite, when someone joins with it, then the answer is 409 invite_expired with a message that names no business
- [ ] Given an unknown token or another person's invite, when someone joins with it, then the answer is 404 invite_not_found with a message that names no business
- [ ] Given no token, when an invite is posted or joined, then the answer is 401

## Out of scope

- Sending the invite by SMS (messaging, B30/B31) and the invite screens and link preview (B38)
- Listing, cancelling or editing invites; invites for roles other than technician
- Neutral answers that hide whether a phone has a Jovi account elsewhere (B45): nothing here says it
- Disabling a tech and ending their sessions (B29)
