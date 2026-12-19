# Shape: setup steps 2 and 3 use the business made in step 1 (B291)

Source: backlog row B291 (#490 review; B290 spec `2026-12-19-1215-web-setup-invite`, Out of
scope: "Setup steps 2 and 3 take the first business with the action from the token, not the one
just made in step 1"), ADR 0010 (one login, many businesses; create calls name the business, "the
only business, or the one the person picks"), product-spec F18 (owner setup).

Problem: `/setup/job-types` and `/setup/invite` take `firstBusinessWith(token, [action])` (lowest
id). A person who is owner in business A and just made business B in step 1 could edit A's job
types or invite into A.

1. **Pass the id in the URL**: setup routes read a `businessId` search param
   (`/setup/job-types?businessId=<uuid>`, `/setup/invite?businessId=<uuid>`). It survives reload
   and back, and needs no storage. `setupSearch` (plain, in `setup-steps.ts`, exported from the
   setup door) keeps it only when it is a uuid, else drops it; both routes use it as
   `validateSearch`
2. **Step 1 hands it on**: `useSetUp` calls `onDone(id)` with the id it made; the root route goes
   to step 2 with `search: { businessId: id }`. Step 2's Continue goes to step 3 with the same
   `businessId`
3. **Pick** (plain `setupBusiness(businesses, wanted, action)` in `setup-steps.ts`):
   - `wanted` given: it, if the token holds it with the action; else null
   - `wanted` missing: the only business in the token with the action; none or several: null
   - null: the page goes to `/` with no call (as today when no business has the action)
     Step 2 needs `business.manage`, step 3 `team.manage`, as today
4. **Hooks** read the search (`useSearch({ strict: false })`) and replace `firstBusinessWith`
   with `setupBusiness`. Pages, words and styles stay the same

## Decisions (small, reversible, autopilot)

- **URL, not storage**: a search param is the smallest thing that survives reload; session
  storage would need clearing and is per tab anyway. The id is not a secret (it is in the token)
- **Wrong or foreign id goes home**, never falls back to another business: a stale or edited link
  must not land in the wrong business
- **Fallback only for exactly one** business (old links, typed URL): one business cannot be the
  wrong one. Several and no id: home, the owner reaches job types and team from the shell
- **No API, contract or DB change.** The API still checks every call (`business.manage`,
  `team.manage`, business from the body)

## Routes

None new. Uses `GET/POST/PATCH /v1/job-types` and `POST /v1/invites` as today.

## Out of scope

- A business picker on setup or shell pages (ADR 0010: none)
- Other owner pages that use `firstBusinessWith` (Team, Settings, Money): not setup steps
