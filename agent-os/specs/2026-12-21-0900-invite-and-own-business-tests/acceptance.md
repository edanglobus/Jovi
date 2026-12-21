# Acceptance: invite sends nothing, a tech owns their own business (B313)

Source: B130 spec `2026-12-15-0510-login-without-sms/acceptance.md` (two lines, quoted in the
headings), ADR 0020 point 7, Edan #210. Each line is one test with the same words. The code
already does this: these tests guard it.

## Invite sends nothing (B130: "Given `POST /v1/invites`, when it answers, then the API sends no SMS and no email")

- [ ] Given `POST /v1/invites`, when it answers, then the API sends no SMS and no email
      (route test, fake DB: fake SMS and email senders hold nothing, and the only database call is
      `create_invite`)
- [ ] Given `POST /v1/invites` on the real database, when it answers 201, then no row is added to
      `platform.outbox`, `platform.queue`, `messaging.notifications`, `identity.sms_codes` or
      `identity.email_codes`, and the fake SMS and email senders hold nothing (`*.db.test.ts`)

## A tech owns their own business (B130: "Given a tech of business B, when they create business A with the same login, then they own A and stay a tech in B")

- [ ] Given a tech of business B, when they create business A with the same login, then they own A
      and stay a tech in B (pgTAP: outcome `created`; their A membership has the `owner` role; their B
      membership is the same row with the `technician` role, the same tech percent, active and not
      deleted; still one `identity.users` row)
- [ ] Given a tech of business B who joined by invite, when they create business A by
      `POST /v1/businesses`, then their next token holds every owner action in A and only the tech
      actions in B, and `GET /v1/me/businesses` lists A as owned and B as not owned (`*.db.test.ts`)

## Permissions

- [ ] Given that person (owner of A, tech of B), when they call `POST /v1/invites` for A, then the
      answer is 201; for B, then the answer is 403 `permission_denied` (`*.db.test.ts`)
- [ ] Given B's owner, when they call `GET /v1/invites` for A, then the answer is 404 `not_found`
      (`*.db.test.ts`)

## Out of scope

- Resend (`POST /v1/invites/{id}/resend`) sending nothing: not a B130 line; B119 (V1) will add SMS
  there by its own decision
- Any route, contract, migration or app change. A line that fails on today's code becomes a build
  phase of this item, not a new feature
- The owner of A joining B by invite: already tested (B38, `identity.routes.db.test.ts`)
