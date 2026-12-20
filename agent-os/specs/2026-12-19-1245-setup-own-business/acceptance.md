# Acceptance: setup steps 2 and 3 use the business made in step 1 (B291)

Source: backlog row B291, ADR 0010 (one login in many businesses; the app fills in the business the
person is acting on), product-spec F18 (owner setup), V0 acceptance F18, B285 and B290 specs.

## Step 1 hands the id on

- [ ] Given setup step 1 makes business B, when it is done, then `/setup/job-types?businessId=B` shows
- [ ] Given step 2 opened with `businessId=B`, when "Continue" is done, then `/setup/invite?businessId=B` shows

## Step 2 picks the business

- [ ] Given a token with `business.manage` in A and B (A's id lower), when `/setup/job-types?businessId=B` opens, then job types are read and saved for B, never A
- [ ] Given `businessId` names a business the token does not hold with `business.manage`, when step 2 opens, then the web home shows and no job types call is made
- [ ] Given `businessId` is not a uuid, when step 2 opens, then it is treated as missing
- [ ] Given no `businessId` and exactly one business with `business.manage`, when step 2 opens, then it uses that business
- [ ] Given no `businessId` and two businesses with `business.manage`, when step 2 opens, then the web home shows and no call is made

## Step 3 picks the business

- [ ] Given a token with `team.manage` in A and B (A's id lower), when "Send invite" is pressed on `/setup/invite?businessId=B`, then `POST /v1/invites` gets business B
- [ ] Given `businessId` names a business the token does not hold with `team.manage`, when step 3 opens, then the web home shows and no invite call is made
- [ ] Given no `businessId` and exactly one business with `team.manage`, when "Send invite" is pressed, then the invite goes to that business
- [ ] Given no `businessId` and two businesses with `team.manage`, when step 3 opens, then the web home shows and no call is made

## Reload

- [ ] Given `/setup/invite?businessId=B` is reloaded, when it shows, then it still invites into B

## Permissions

- The business pick is display only; the API checks `business.manage` and `team.manage` in the
  business named in each call (existing API tests: a tech gets 403, a caller outside gets 404)
- Business A vs B: covered by the lines above; a setup page never falls back to another business
  when an id is given

## Out of scope

- A business picker (ADR 0010); other owner pages that use `firstBusinessWith`
- Any API route, contract or DB change
