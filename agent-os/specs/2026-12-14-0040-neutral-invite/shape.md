# Shape: Neutral invite answer (B45)

## Scope

Security (from B36): inviting a phone must never tell the owner whether that phone already has
a Jovi account (in another business, removed, or none). B08 already answers the same way; this
item proves it with tests so a later change can't break it quietly.

## Routes

No new route. `POST /v1/invites` (B08) keeps its contract: 201 `invite` + `token`, 409
`already_member` only for an active member of the owner's own business, which they can see.

## Decisions (autopilot, small and reversible)

- **Tests only**: the database already builds the answer from the invite row (typed name, the
  business's default percent), never from `identity.users`. The tests pin that down
- **What counts as the same answer**: same outcome, same keys, and name and percent from the
  invite. Ids, phone and expiry differ by nature
- **Join is not part of this**: only the invited person joins, and they know their own account.
  Join with a wrong token or phone already answers `not_found` for every case (B08)

## Out of scope

- See `acceptance.md`
