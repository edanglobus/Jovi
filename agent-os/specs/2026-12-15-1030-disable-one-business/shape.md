# Shape: Disable a tech closes only that business (B117)

## Scope

Edan's decision on issue 52 (2026-12-14), now in `reference/v0-acceptance.md` Security and
`reference/product-spec.md` 8.6: "Disabling a tech blocks that business at once; their sessions
end only if they have no other active business." B29 ended every session of the person, so a
tech who also works for another business was signed out there too. This slice changes only the
database function `identity.disable_member`. No new route, no new table, no app screen.

## Routes

No new route. `POST /v1/members/disable` keeps its input, answer and errors (B29, B111). Only
its contract description changes ("their sessions end only when no other business is left"),
so `apps/api/openapi.yaml` is regenerated with `pnpm contract`.

## Decisions (autopilot, small and reversible)

- **Other active business** has the same meaning as `platform.my_business_ids()`: a membership
  that is `active`, not removed, in a business not removed, with a role not removed (person
  not removed). A disabled, removed or deleted-business membership does not count. A pending
  invite does not count (not a membership yet)
- **The check runs after the change**, in the same call and under the membership row lock, so
  the business being disabled never counts as "other". All the person's memberships are
  locked first (id order), so two owners disabling the same person at once can't both skip it
- **Other business left**: no `auth.sessions` or `auth.refresh_tokens` row of the person is
  deleted. Their current token may still list the disabled business in its claims until it
  refreshes (up to 1 hour), but live RLS (`my_business_ids()`, `can()`) refuses it at once
  (ADR "token claims never count"). The next refresh drops it from the claims
- **No other business left**: as B29, every session and refresh token of the person goes
- **Everything else stays as B29 and B111**: the membership turns off, open invites for their
  phone in that business stop working, a retry does nothing, the same answer, the same
  permission checks (`team.manage`, `protected_member`), audit by the existing trigger
- **Remembered web session (B118)** follows the Supabase session: kept when sessions stay,
  `identity.web_session_ends_at` answers null when it is gone
- **Migration** `20261215103100_disable_one_business.sql` replaces `identity.disable_member`
  (never edit the merged one); grants stay `jovi_api` only

## Out of scope

- See `acceptance.md`
