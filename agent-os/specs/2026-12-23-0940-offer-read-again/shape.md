# Shape: The phone reads an offer again after an old token (B513)

Follows B395 (`2026-12-23-0037-offer-answer-retry`, #773). Its lines stay, but its "Not covered: 404"
is now covered.

## Why

The API's gate reads the businesses and actions in the token, which can be an hour old. The phone
shows both refusals as "This offer is no longer open", also for a live offer:

- **403** (`no_business`, `permission_denied`): B395 retries Accept and Can't, but the offer screen's
  own read (`getOffer`) does not. So an offer opened from the list or by tapping the push looks gone
- **404**: a tech who works in A and just joined B. The token has A only, so `assertMember` answers
  404 for B, to the read and to both answers

## Rule

`sendAnswer` in `tech-job/offer-press.ts` already has the steps: remember the person, send, refresh
once, check it is still that person, send once more. Share them between the read and the answers:

1. **When.** The first result is a 403, or a 404 while the token that was signed in before the first
   send lists at least one business, but not this offer's (`businessesFromToken`, `@jovi/shared`)
2. **An ordinary 404** (canceled, declined, removed) has the business in the token: no refresh. A
   token with no business gets a 403, never a 404, so an empty or unreadable list is not a reason
3. **Time.** Answers keep their 30 s limit. A read has none: it changes nothing
4. **TanStack Query** runs a failed read once more by default (`QueryProvider`), which would refresh
   twice. The offer's query does not retry a gone code (`isGoneCode`); other failures retry as today

Safe to send twice: these refusals come from the gate, before anything changes.

A removed tech who opens an old offer pays one refresh and one read more, then sees the same words.
So does a tech over the token's cap of 20 businesses (B92): a refresh can't help there.

`hooks/use-offer.ts` only wires this. No API, contract, table, screen or word changes.

## Touches

`apps/mobile/src/features/tech-job` (`offer-press.ts`, its test, `hooks/use-offer.ts`),
`apps/mobile/AGENTS.md` (the B395 line). No tables.
