# Shape: SMS code login hardening (B150)

## Scope

Two findings from the B42 security review (backlog B150) on
`apps/api/src/modules/identity/application/sms-codes.ts` (`verifySmsCode`):

1. **Release only before the session exists.** Today any throw from `mintFor` releases the
   claimed code. But Supabase issues the session inside the `verify` call (`POST /verify`) of
   `mint`. If that call times out, answers 5xx through a proxy, or its 2xx body fails to parse,
   the session may already exist. Releasing then makes the code unspent again: the same code
   can mint a second session. Rule: release only when minting failed **before** the `verify`
   request was sent (`ensurePhoneUser`, `get_user`, the placeholder check, `generate_link`, or
   the unavailable minter). Once `verify` was sent, any failure keeps the code spent (fail
   closed, like a crash between claim and release in B42). The person asks for a new code
2. **Same database work for "no live code".** A wrong code runs `sms_add_wrong_try` (one more
   DB round trip); no live code (no row, used, replaced, expired or out of tries) runs only the
   dummy compare. The time difference tells a caller whether the phone has a live code. Rule:
   the no-live-code path also calls `addWrongTry`, with a fixed id that matches no row
   (`00000000-0000-0000-0000-000000000000`; `gen_random_uuid()` never makes it). Same SQL,
   same round trip, no row changes

## Rules

- **Port** (`integrations/auth-session/port.ts`): `mint` says on its error whether the session
  may already exist: a readonly `sessionMayExist: true` on the thrown error once the `verify`
  request was sent, absent before. Supabase adapter sets it for any failure from the `verify`
  step on (fetch throw, non-2xx, bad body, `read_claims`-style parse). The unavailable minter
  and every earlier step never set it. Fake minter: a test switch to fail before or after issue
- **Identity**: `mintFor` keeps the flag on `LoginUnavailable` (own field, no integration
  internals read: identity reads it through its own `LoginSessions` port type).
  `verifySmsCode` calls `store.release` only when the flag is not set; it logs one `warn`
  `sms_code_kept_spent` with no phone, code or user id when it keeps the code spent
- **Answer** stays 503 `auth_unavailable` in both cases: no route, contract or error code
  change, so no `openapi.yaml` change
- **No-live-code**: `NO_CODE_ID` constant next to `NO_CODE_HMAC`; the in-memory store treats it
  as no row (it already ignores unknown ids). No DB function changes, so **no migration**: the
  existing `identity.sms_add_wrong_try(uuid)` updates zero rows for that id
- Nothing raw logged (B42 rule): no phone, IP, code, token or vendor body in any new line

## Touches

`apps/api/src/modules/identity` (application `sms-codes.ts`, `ports.ts`, memory store, tests),
`apps/api/src/integrations/auth-session` (port, supabase, fake, tests). Tables: none (calls
`identity.sms_add_wrong_try` as is)

## Out of scope

- Making both paths equal in wall time to the microsecond (network jitter dominates); this
  slice makes them do the same work: one compare and one `sms_add_wrong_try` call
- Ending a session that Supabase may have issued after a failed `verify` (no session id known)
- A new error code telling "ask for a new code" apart from "retry" (both 503 `auth_unavailable`;
  the app copy is B152's)
- The send-failure path (B151, done), real SMS (B31), app screens (B152)
