# Acceptance: Neutral invite answer (B45)

Sources: `reference/product-spec.md` section 8.6 (a tech can serve many businesses; tenant isolation:
one business never learns about another), backlog B45 (from B36 review: "an invite never shows
whether a phone has a Jovi account"). Database lines become pgTAP in
`supabase/tests/neutral_invite.sql`; the contract line is vitest in `packages/shared`.

## Database

- [x] Given a phone with no account, one signed in but in no business, one with an account in another business and one of a removed person, when the owner invites each, then all answers are created with the same keys
- [x] Given a phone whose account has another name, when the owner invites it with a typed name, then the answer has the typed name and the business's percent, not the account's
- [x] Given a phone whose account is an owner elsewhere, when the owner invites it, then the answer is created, not already member

## Contract

- [x] Given the invite answer, when its fields are listed, then it has only the invite's own fields and nothing about an account

## Out of scope

- Join answers (only the invited person sees them; B08 already answers `not_found` for a wrong
  token or phone)
- Rate limits on invites and joins (B52)
- What the member list shows after someone joins (their account name): they joined, so the
  owner may see it
