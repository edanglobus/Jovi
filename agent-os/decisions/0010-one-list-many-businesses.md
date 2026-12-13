# 0010 A person in many businesses sees one job list, no business switcher

Status: accepted
Date: 2026-12-12

## Context

A tech can serve many businesses (product-spec 8.4). B04 gives a token one `business_id`, so a
person with two active memberships gets no business. Issue #19 asked how they pick one.

## Decision (Edan)

- No business picker. The person sees jobs from all their businesses in one list, with a filter
  by business
- Every action is checked against the business that owns the record (the job, customer or
  settlement), and the person's active membership and permissions in that business. The business
  comes from the record, never from a business chosen in the session
- Lists read from all the person's active memberships, with an optional business filter. Create
  calls take an explicit `business_id` in the body, checked against an active membership with the
  needed permission. The app fills it in: the only business, or the one the person picks on the
  create screen when they have more than one
- Money stays per business: balances, ledger lines and settlements are shown separately for each
  business, never added together
- RLS lets a row through when its `business_id` is one of the person's active memberships
  (membership only). The API checks the action's permission in the record's business. A disabled
  membership drops that business's rows at once and does not change the other business's rows

## Consequences

The token can no longer carry a single `business_id` claim as the only key; B34 changes the
token, RLS helpers and permission check. Until then the single-membership rule in B04 stays and
keeps data safe. The pilot has one business, so nothing is blocked.

Done in B34: RLS reads memberships live (`platform.my_business_ids()`, `platform.can()`), the
token carries `businesses` (id -> keys) for the API, and `assertCan` checks the record's business.
