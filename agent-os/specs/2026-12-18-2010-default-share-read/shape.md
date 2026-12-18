# Shape: Read the business default share (B254)

## Scope

The web member drawer shows "Business default" with the business's default tech percent. Today
it guesses it from a member who follows the default (B245), so it shows no number when every
tech has a custom percent. Add one read route for the default and use it in the drawer.

Sources: product spec 8.6 ("Manage techs and split percents": owner), product spec data model
(`businesses`: default split), v0-acceptance F4 (whole percents 0-100), the approved design
`design/web/new-team-actions-job-money-insights-and-log-in-web/` (Member drawer Turned on
`211:9804`: "Business default" with its percent), B245 learning in PR #372.

Web Settings is still `ComingSoonPage` (`apps/web/src/routes/settings.tsx`), so it is not part of
this item: its own row uses this route when built.

## Contract (new)

| Field  | Value                                                                                                                                           |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| id     | `getBusinessSplit`                                                                                                                              |
| Method | `GET /v1/businesses/{businessId}/split` (the read pair of `setBusinessSplit`)                                                                   |
| Access | `team.manage` (who sets techs' percents; they already see it in `percentInUse`)                                                                 |
| Input  | `businessId` path param, a uuid                                                                                                                 |
| Answer | 200 `{ split: { businessId, defaultTechPercent } }` (`businessSplitSchema`)                                                                     |
| Errors | 400 `validation_failed` (not a uuid), 401, 403 `permission_denied` (no `team.manage`), 404 `not_found` (not in the business, or it was removed) |

Written in `packages/shared/src/contract/identity.ts` and exported; not in `identityRoutes` until
the API serves it (`test-writer` adds it and runs `pnpm contract`).

## API (`apps/api/src/modules/identity`)

- DB: new definer function `identity.business_split(business uuid) returns jsonb` (new migration),
  checks `platform.can(business, 'team.manage')` live (42501 otherwise, same for another
  business), answers `{outcome: 'found', split}` or `{outcome: 'not_found'}` for a removed
  business. Reads `identity.businesses` only; writes nothing, so no audit row. Granted to
  `jovi_api` only
- Repo: `readBusinessSplit` on `SplitPercentsRepo` (`split-percents.repo.ts`), parsed with the
  existing `splitRow`
- Application: `getBusinessSplit` next to `setBusinessSplit`; route in `split-percents.routes.ts`

## Web (`apps/web/src/features/team`)

- `api.ts`: `readSplit(businessId)`; query under `teamKey(businessId)` so a team read again
  reads it too
- `hooks/use-member.ts`: `defaultPercent` comes from the read, not from the members
- `member.ts`: drop `businessDefault` (members guess) once nothing uses it
- While the read has not answered, or it failed: "Business default" shows no number (as today
  with no number) and the drawer works the same. The team list's own errors still decide 403/404
