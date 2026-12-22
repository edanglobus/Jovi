# Shape: A tech's open offers, and jobs that day (B376)

Today on the phone (B352) shows open offers on top, and "Who should take it?" (B377) shows how many
jobs each tech has. The API has one offer by job id and no job count. Source, already approved:
`../2026-12-22-0900-ux-review/` (`shape.md` changes 2 and 5).

## The change

- New `GET /v1/my-offers` (`listMyOffers`): the caller's own open offers, `{ offers: OfferView[] }`,
  the same fields as `getOffer`. One list across businesses, like My schedule (ADR 0010)
- `getFreeTechs`: each tech adds `jobsThatDay`. Nothing is removed

`dispatch.my_open_offers()` lists; `dispatch.offer_card` builds one offer and `dispatch.offer_view`
now uses it too, so the list and the page can't disagree on what a tech may see.

## Decisions

- Open = no answer yet, the one rule offers have today. An offer has no clock: it "expires" when
  someone else takes the job, or it is assigned, canceled or pulled back (`taken`)
- Only businesses where the caller holds `job.accept` now, checked live
- Newest sent first, then job id. No paging: open offers are few
- The list never locks a job row. `offer_view` stops locking too: it only reads
- Jobs that day = the tech's accepted, on the way, arrived and done jobs in this business that start
  on the asked job's day, in the business time zone. The asked job counts when the tech holds it.
  Canceled jobs don't count. Jobs in another business are not shown to this one, so not counted

## Touches

- `supabase/migrations/20261222210000_open_offers.sql`, no table changes
- `packages/shared/src/contract/{dispatch,jobs}.ts`, `apps/api/src/modules/{dispatch,jobs}`,
  `apps/api/openapi.yaml`; web and phone only where a `FreeTech` is built (type and test data)
