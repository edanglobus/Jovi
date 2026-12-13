# Shape: Tech invites API (B08)

## Scope

F18 and 8.6: the owner invites a tech by phone (with name and split percent); the tech joins only
with that invite, tied to their phone, within 7 days. This slice is the API and database side.
Sending the link by SMS and the screens (0.6, 0.7) come with B30/B31 and B38.

## Routes

| Method | Path               | Access        | Errors                                                                                  |
| ------ | ------------------ | ------------- | --------------------------------------------------------------------------------------- |
| POST   | `/v1/invites`      | `team.manage` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 409 `already_member` |
| POST   | `/v1/invites/join` | `signed_in`   | 400 `validation_failed`, 404 `invite_not_found`, 409 `invite_expired`                   |

- Create body: `businessId` (ADR 0010: create calls name the business; `team.manage` checked in
  it), `phone` (typed any way, saved as E.164), `name` (1-80, trimmed), `techPercent` (whole
  0-100, optional: the business default). Answer 201: `invite` (`id`, `businessId`, `phone`,
  `name`, `techPercent`, `expiresAt`) and `token`
- Join body: `token`. Answer 200: `business` (`id`, `name`, `timeZone`, `defaultTechPercent`).
  The app refreshes the session after it, so the token holds the new business (as B07)
- `signed_in` on join: the tech has no business yet. The token in the body, not the path, so it
  stays out of request logs

## Decisions (autopilot, small and reversible)

- **Token**: 32 random bytes from the API (`crypto.randomBytes`, base64url). The database keeps
  only its SHA-256, so a database read can't join anyone. The token goes back once, to the owner
  who made it, so the app can share the link until SMS sending exists
- **One open invite per phone per business**: inviting the same phone again revokes the old one
  (`deleted_at`), so only the newest link works
- **Join answers**: unknown token, another phone (so also an invite someone else used), or no
  verified phone: 404 `invite_not_found`; expired (7 days) or replaced: 409 `invite_expired` ("This invite expired
  or was replaced. Ask the business for a new one"). Neither names the business. A retry by the
  person who used it answers the business again (safe retry from the device)
- **Join** adds a `technician` membership with the invite's percent. A removed membership stays
  removed and a new row is added. A disabled membership comes back on as a technician with the
  invite's percent, never with its old role (the invite says technician). It makes the person's
  `identity.users` row from the verified auth phone (B36) when there is none, with the invite's
  name. A removed person or business answers not found
- **Already a member**: 409 `already_member` on create, matched on `identity.users.phone` (kept
  equal to the verified auth phone since B36). It tells the owner only about their own business,
  which they can see anyway
- **No rate limit on join yet**: the token is 256-bit, so guessing is not a risk; per-user and
  per-IP limits come with B52
- **Table** `identity.invites` (identity owns memberships). RLS on, no read for `authenticated`:
  only the API reads it through definer functions. `phone`, `name`, `token_hash` are personal in
  the audit log (ADR 0011)

## Out of scope

- See `acceptance.md`
