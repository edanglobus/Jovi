# Shape: Cap businesses owned per person (B48)

- **Where**: `identity.create_business` in a new migration `20261214141000_business_create_limit.sql`
  (same function as `20261214060000`, plus the cap). The check runs after the "same id again"
  answer, so a retry of a saved business still answers `existing`
- **Race**: a person creating two businesses at once takes an advisory lock on their own user
  id first, so two calls can't both pass the count
- **Count**: live businesses (`deleted_at is null`) where the caller has a live `owner`
  membership on a live role
- **Errors**: outcome `business_limit_reached` -> 409 `business_limit_reached`
  ("You own the most businesses one person can have"). Route `POST /v1/businesses` (access
  `signed_in`) gets the new 409 in its contract; `pnpm contract` regenerates `openapi.yaml`
- **Decision (autopilot, reversible)**: cap 5, a constant in the function. Not env config: the
  same in every environment. Plans (B86) may set their own limits later
