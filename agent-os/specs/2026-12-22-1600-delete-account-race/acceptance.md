# Acceptance: Delete my account race (B356)

Each line becomes one test with the same words. Tests are written before code.
Source: the review of #618 (B323 shape, "Not locked"), backlog B356, product-spec 8 (a removed
person keeps no access). Race lines run on two connections in forced order (`pnpm test:db`).
People: Dani has an account and no business, invited to Bright Home on her own phone; Avi has an
account and no business.

## Join by invite and delete at the same time

- [ ] Given Dani deletes her account and joins Bright Home by invite at the same time, when the delete gets her user row first, then the join gets 404 invite_not_found, she has no membership in Bright Home and the invite is not used by her
- [ ] Given Dani deletes her account and joins Bright Home by invite at the same time, when the join gets her user row first, then the join answers joined and the delete gets 200, and her Bright Home membership is ended with an account.delete audit row there
- [ ] Given Dani deletes her account and joins by an invite to her own phone at the same time, when either call gets her user row first, then no answer is a 500 (no deadlock)

## Create a business and delete at the same time

- [ ] Given Avi deletes his account and creates a business at the same time, when the delete gets his user row first, then the create gets 409 phone_not_verified and no business or membership is made
- [ ] Given Avi deletes his account and creates a business at the same time, when the create gets his user row first, then the create answers created and the delete gets 200 with that business in closedBusinessIds, the business is closed and his membership there is ended

## No change otherwise

- [ ] Given no delete runs, when a person joins by invite or creates a business, then the existing B38, B130 and B26 tests still pass (same answers)

## Permissions

- [ ] Given anon, authenticated or service_role, when they run identity.join_invite or identity.create_business, then they are refused (only jovi_api runs them)
- [ ] Given Dani deletes her account while Mike joins Bright Home, when both finish, then Mike's join and membership are unchanged (the lock is only on Dani's own user row)

## Out of scope

- **A join into a business that closes at the same time** (its sole owner deletes their account
  while a tech joins): the tech may end with a membership in a closed business, which
  `my_business_ids` already skips, so it gives no access. Not this finding; a follow-up if wanted
- **A person with no identity row** (a phone login from before V0) creating a business while
  deleting: no V0 account reaches it (every V0 sign up writes the row)
- Any route, contract or screen change
