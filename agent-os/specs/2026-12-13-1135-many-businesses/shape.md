# Shape: Many businesses per person (B34)

## Scope

A tech can serve many businesses (`reference/product-spec.md` 8.4). Edan decided how (issue #19,
ADR 0010): no business picker, one list across businesses, every check by the record's business.
B04 gave a token one `business_id` and refused a person with two memberships. This item replaces
that with per-business access:

- **Token**: the access token hook writes `businesses`, a map of business id to that membership's
  permission keys, for every active membership in a live business. `business_id` and
  `permissions` are gone
- **RLS** reads memberships live from the database, not from the token: a row passes when its
  business is one of the person's active memberships (`platform.my_business_ids()`), and an action
  rule passes when the person's role in that row's business holds the key
  (`platform.can(business_id, key)`). A disabled membership drops that business's rows at once and
  leaves the other businesses alone
- **API**: `Caller.businesses` replaces `businessId` and `permissions`. `requirePermission(key)`
  stays as a route gate (the key in at least one business). Handlers call
  `assertCan(caller, businessId, key)` with the business of the record (or the create body):
  not a member gives 404 `not_found`, a member without the key gives 403 `permission_denied`
- The old token helpers `platform.current_business_id()` and `platform.has_permission(key)` are
  dropped, so no new policy can lean on a session business

## Decisions

- RLS checks the database, the API checks the token. RLS is the last net and must be exact at
  once (ADR 0010). The API has no database yet; a removed permission lasts in the API until the
  token expires (1 h). B29 (sessions revoked within a minute) closes that gap
- The two RLS helpers are `security definer`: they must read memberships past memberships' own
  policy (a policy that reads its own table recurses). They return only the caller's own data
  (keyed by `auth.uid()`), take no user id, and run with `search_path = ''`. The isolation suite
  names exactly these two as allowed; every other security definer function stays closed
- A member without the key gets 403, a non-member gets 404, so the API never says that a record
  of another business exists (`permission-matrix.md`: other business = 404)
- Money stays per business (balances, ledger, settlements): no money table exists yet. The rule
  goes into `standards/database/rls.md` for B16-B18

## Source

- `reference/product-spec.md` 8.4 (tech in many businesses), 8.6 (permissions per action)
- `agent-os/decisions/0010-one-list-many-businesses.md` (Edan, issue #19)
