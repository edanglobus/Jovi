# Shape: Resend offer push cooldown (B309)

B297 lets the owner resend a job to picked techs; a picked tech who holds an open offer gets a
new `sent_at`, and `messaging.notify_offers` pushes again. Nothing stops pressing Resend over
and over, so one tech could get many pushes in a few seconds (PR #524 security review). Rule:
a listed tech whose open offer was sent less than 1 minute ago keeps it as it is: same
`sent_at`, same `sent_by`, so no new push. At 1 minute or more it is sent again as in B297.

## Database

New migration `20261220223000_resend_push_cooldown.sql` (sorts after pre-develop's newest
`20261220213000`): `create or replace function dispatch.send_offers(uuid, uuid, uuid[])`,
same signature, grants and checks. One change in the upsert's open-offer clause:

```sql
or (send_offers.techs is not null and dispatch.job_offers.answer is null
    and dispatch.job_offers.sent_at <= clock_timestamp() - interval '1 minute')
```

- The outcome stays `sent` and the answer lists the offer as it is (no error: the tech already
  holds the offer, the owner did nothing wrong)
- Other listed techs are not held back: a tech with no offer still gets a new one, a tech
  whose open offer is 1 minute old or more gets it again
- `taken` offers reopen as today (that is a new sending after a hand back, not a resend)
- With no list (`techs` null) nothing changes
- Two resends at the same moment: `on conflict do update` locks the row and checks the
  `where` against the newest row, so the second one sees the new `sent_at` and skips it
- The 1 minute lives in this one function, with a comment saying why

No change in `modules/messaging`, the event or the outbox. Tables: `dispatch.job_offers`.

## Contract: `sendOffers` (same route, same shape, new words)

Only the `techIds` description grows:

> Leave out to send to everyone in the business who can accept, except you. Listed: only these
> techs; one who already holds an open offer gets it again (new sentAt and a new push), unless
> it was sent less than 1 minute ago

No route is added. `openapi.yaml` is regenerated (`pnpm contract`) in the spec commit.

## API code

None expected: `sendOffers` passes `techIds` through. Tests only, in
`dispatch.routes.db.test.ts` with the real outbox.

## Web

None: the drawer already reads again after 201 and shows the offer's age from `sentAt`.
