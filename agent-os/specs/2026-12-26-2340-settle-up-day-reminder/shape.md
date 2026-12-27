# Shape: The settle-up day reminder (B809)

Edan, 2026-12-26: asked if the weekly settle-up is just a reminder, and said yes to a phone notification on that
day "but make option to turn it off". Today the day only shows inside the app (Today, Money).

## Scope

On the business's settle-up day at 17:00 its time, each person who may settle up gets one `settle_up_day`
notice when a tech's balance is not zero: a center row, and a push unless quiet hours hold it. It has its own
switch in Notification settings, on by default. It is a reminder: nothing is closed.

## Decisions (small, reversible)

- **17:00**: most of the day's jobs are closed, so the amounts are right, and it is before the evening summary
  (19:00). An owner who settled earlier that day gets nothing
- **Who**: holders of `settlement.manage` and `balance.view_all`: the words show balances
- **Words** (push only): "Settle-up day at Lock Pros" and "Dani owes you $310 · You owe Mike $120", biggest
  first, three techs at most, then "2 more". The row in the center says "Settle-up day reminder" and the business
- **Never about yourself**: an owner's own old balance is left out of their words, and alone sends nothing
- **A tap opens Money**, from the push and from the row, on the phone and on the web
- **The switch** is the category list everyone has already; the web has no notification settings page.
  The phone shows owner switches to who holds `job.view_all`: a later role with the money rights only needs that rule changed

## Flow

```
pg_cron hourly (minute 52) -> messaging.plan_settle_up_reminders() (owner only)
  -> businesses whose local time is 14:00 to 17:00 on their settle-up day (door identity.settle_up_days):
     one 'messaging.settle_up_reminder' queue item {day}, run_at 17:00 local
  -> worker -> messaging.settle_up_reminder(business, day) (jovi_api, no caller, one transaction)
     -> skipped not_today | day_changed, else ok {businessName, balances[], notifications[]}
  -> API makes each person's words and pushes
```

Planned at most three hours ahead, so a changed day or time zone needs no moving of items; the send checks the day
again. Safe to repeat: a person who has the notice of that local day gets no second one. No new table.
The balances come from the door `ledger.open_balances`, the same numbers as Today.

## Touches

`packages/shared/src/contract/messaging.ts` (category, so `openapi.yaml`), `apps/api` messaging and push words,
`apps/mobile` and `apps/web` notifications, the Privacy page (what Expo gets), one migration of functions and one
cron job. No route, table or permission changes. An app build that doesn't know the kind shows a plain notice (B511).

## Release

Not in the 2026-12-27 pilot release: merge after promotion PR #1041.
