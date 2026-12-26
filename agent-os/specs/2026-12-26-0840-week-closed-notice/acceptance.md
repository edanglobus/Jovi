# Acceptance: The week closed notice (B646)

Sources: `reference/product-spec.md` F17 (tech: "week closed"; quiet hours; in-app center) and F5 ("Closing a period
writes a `settlement`"); `reference/v0-acceptance.md` F5, F17 and Security.

## Database (`supabase/tests/week_closed_notice.sql`)

- [ ] Given a tech with open entries, when the owner closes their week, then the tech gets one `week_closed` with no job, and nobody else gets one
- [ ] Given that notice, when it is saved, then one `NotificationSaved` outbox row has its id, the tech, no job and the category
- [ ] Given a week closed before, when new entries come and it is closed again, then the tech gets a second `week_closed`
- [ ] Given a close refused as `nothing_to_settle` or `balance_changed`, when it answers, then no `week_closed` is written
- [ ] Given a tech who turned `week_closed` off in that business, when their week is closed, then the settlement is written and there is no notice and no push
- [ ] Given a tech inside quiet hours, when their week is closed, then the center row is written and no outbox row
- [ ] Given an owner who also takes jobs, when they close their own week, then they get no `week_closed`
- [ ] Given a tech who left the business, or one with no login, when their week is closed, then the settlement is written and there is no notice

## API (`settlements.test.ts`, `settlements.routes.db.test.ts`)

- [ ] Given a close answered `closed`, when the use case runs, then the outbox is asked to deliver once; a repeat and every refused close ask for none
- [ ] Given a settled week, when the same key is sent again, then the tech still has one `week_closed`

## Permissions

- [ ] Given a tech in businesses A and B, when A's owner closes their week, then the notice is A's only
- [ ] Given another tech of A, or the owner of B, when they read their center, then they don't see that notice
- [ ] Given a caller without `settlement.manage`, when they try to close a week, then it is refused and no `week_closed` is written
- [ ] Given `messaging.notify_week_closed`, when its grants are checked, then no role can run it; `jovi_api` can still run `ledger.close_settlement`

## Out of scope

- The amount in the notice, a tap that opens the settlement, automatic week close: see `shape.md`
