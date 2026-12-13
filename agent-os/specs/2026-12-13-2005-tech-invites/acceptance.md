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

- [x] Given an owner, when they invite a phone, then an invite is saved for 7 days with the phone, name, tech percent and a hash of the token, never the token
- [x] Given no tech percent, when an owner invites a phone, then the invite takes the business default tech percent
- [x] Given an open invite for a phone, when the owner invites the same phone again, then the old invite stops working and only the new one is open
- [x] Given a phone that is already an active member, when the owner invites it, then the answer is already member and nothing is saved
- [x] Given a tech of the business, when they invite a phone, then the database rejects it
- [x] Given an owner of another business, when they invite a phone into this one, then the database rejects it
- [x] Given an invite for the caller's verified phone, when they join with its token, then they are an active technician of the business with the invite's percent and the invite is used
- [x] Given a person with no identity user yet, when they join, then their identity user is saved with their verified phone and the invite's name
- [x] Given an invite the caller already used, when they join with it again, then the answer is the same business and nothing changes
- [x] Given a person who used an invite and was disabled since, when they join with it again, then the answer is not found
- [x] Given a disabled owner of the business, when they join with a technician invite, then they are active again as a technician with the invite's percent
- [x] Given a removed person, when they join with an invite for their phone, then the answer is not found and nothing is saved
- [x] Given a removed business, when its invited person joins, then the answer is not found
- [x] Given an invite used by someone else, when another person joins with it, then the answer is not found and nothing is saved
- [x] Given an invite older than 7 days, when the invited person joins, then the answer is expired and no membership is added
- [x] Given an invite for phone A, when a person with verified phone B joins with its token, then the answer is not found and no membership is added
- [x] Given a token that matches no invite, when someone joins with it, then the answer is not found
- [x] Given a person without a verified phone, when they join, then the answer is not found and nothing is saved
- [x] Given a signed-in person with no invite, when they add their own membership to a business, then the database rejects it
- [x] Given the invite functions, when their grants are checked, then only the API role can run them
- [x] Given invites, when signed-in users read the table, then they can't (only the API reads it)
- [x] Given an owner who invites a phone, when the audit log is read, then the invite row names them and keeps no phone, name or token hash value

## API

- [x] Given an owner, when they post an invite with a phone typed as "(555) 123-4567", then they get 201 with the invite (phone "+15551234567", expiry in 7 days) and a token
- [x] Given two invites, when their tokens are compared, then they are random, long and different
- [x] Given a phone that is not a phone, or a percent above 100, when the invite is posted, then the answer is 400
- [x] Given a tech, when they post an invite, then the answer is 403
- [x] Given a business the caller is not in, when they post an invite for it, then the answer is 404
- [x] Given a phone that is already an active member, when the invite is posted, then the answer is 409 already_member
- [x] Given the invited person, when they post the token to join, then they get 200 with the business
- [x] Given an expired or replaced invite, when the invited person joins with it, then the answer is 409 invite_expired with a message that names no business
- [x] Given an unknown token, another person's invite or an invite someone else used, when someone joins with it, then the answer is 404 invite_not_found with a message that names no business
- [x] Given a join body with no token or a short one, when it is posted, then the answer is 400
- [x] Given no token, when an invite is posted or joined, then the answer is 401

## Out of scope

- Sending the invite by SMS (messaging, B30/B31) and the invite screens and link preview (B38)
- Listing, cancelling or editing invites; invites for roles other than technician
- Neutral answers that hide whether a phone has a Jovi account elsewhere (B45): nothing here says it
- Disabling a tech and ending their sessions (B29)
- The `TechnicianAdded` event (architecture): nothing listens to it yet
