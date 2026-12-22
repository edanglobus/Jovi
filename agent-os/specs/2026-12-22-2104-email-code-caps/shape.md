# Shape: Count the emailed code limits per purpose (B411)

Backlog B411, from the review of #666. Today every emailed code to an address counts into one cap
of 5 an hour. Anyone who knows Dani's email can ask for 5 password resets and she can't get the
code to delete her account. Her delete codes also use up her resets. Builds on B132
(`../2026-12-15-0510-login-without-sms/`, choices 2 and 3) and B391
(`../2026-12-22-1804-delete-account-code/`). API and database only; no new route, field or error.

## Every limit that touches an emailed code

| Limit                                                         | Counted by                               | Per purpose today | After B411     |
| ------------------------------------------------------------- | ---------------------------------------- | ----------------- | -------------- |
| 5 requests an hour                                            | address (for a reset: the name as typed) | no                | **yes**        |
| 30 s resend wait                                              | address, as above                        | no                | **yes**        |
| 20 requests an hour                                           | IP                                       | no                | no, shared     |
| 50 requests a UTC day, with the alert                         | everyone                                 | no                | no, shared     |
| 5 wrong tries                                                 | one code row                             | yes               | yes, no change |
| Newest code only                                              | address, purpose and person              | yes               | yes, no change |
| 10 minutes to live                                            | one code row                             | yes               | yes, no change |
| 20 verify calls in 15 minutes                                 | IP                                       | no                | no, shared     |
| Wrong password lock (an email change asks the password first) | account and IP                           | not a code limit  | no change      |

Nothing else limits these routes: there is no general limit per account. SMS codes have their own
tables and are not touched.

## How many emails a stranger can cause

Emails to one inbox in an hour, from people with no session of its owner:

| Inbox                      | Today                                     | After                                                     |
| -------------------------- | ----------------------------------------- | --------------------------------------------------------- |
| A person with an account   | 10: 5 for the email, 5 resets by username | 15: 5 sign up notices, 5 resets by email, 5 by username   |
| An address with no account | 5                                         | 10: 5 sign up codes, 5 email change codes (needs a login) |

- An unknown name's reset, and an email change to a taken address, count but send nothing. So the
  three open purposes never all reach one address: 10 per address is a real ceiling, not 15
- `account_delete` goes only to the caller's own login email. Only a stolen session adds those 5
- One IP still causes at most 20 an hour, and all addresses together get at most 50 a day. So the
  most one inbox can get in a day does not change: 50

Guessing gets no easier: each purpose keeps 5 codes an hour with 5 tries each, 25 guesses in a
million. That is what one purpose could already have when nobody used the others.

## Decisions (autopilot)

- **Per purpose for all four purposes**, not only a separate count for `account_delete`. A sign up
  request by a stranger then can't block a reset either, and the rule is one sentence
- **The resend wait too.** Shared, a stranger could still hold the person back 30 seconds at a
  time, and a person who just reset the password would wait for no reason
- **No extra ceiling per address over all purposes.** Any shared count that a stranger can fill
  brings the block back. The ceiling is the table above, plus the IP and day caps, which stay
  shared on purpose. A new purpose must redo the table here
- **IP and day caps stay shared**: per purpose they would allow 80 an hour from one IP and 200 a
  day, over the email vendor's free plan (B132 choice 2)
- **Inside one purpose nothing changes**: a stranger can still use up the 5 resets of an email,
  as today
- **Same numbers, order and answers**: IP, address, day, resend. A refused request stores and
  sends nothing. The log's limit names stay
- **No answer tells more about accounts, and one leak closes.** Rows count the same for a known
  and an unknown name or address, per purpose. Today Dani's delete codes can make a stranger's
  first sign up request answer 429: a hint, as only an account can ask for them. After B411 they
  no longer count against a public route's address limits

## Code

- New migration `20261223060000_email_code_caps.sql`: a second
  `identity.email_send_counts(purpose text, address_hmac, ip_hmac, hour_ago, day_start)`, same
  lock first, `security definer`, `search_path = ''`. `by_address` and `last_to_address_at` read
  only rows of the purpose; `by_ip` and `today` read all. Execute for `jovi_api` only
- **The old four-argument function stays**, with its grant: the version still running calls it
  while a deploy migrates first. Until the new one runs, the old shared cap holds, which is only
  stricter. Dropping it is a later release (B132's old `email_add_code` is still there too)
- No table, index or data change. `email_codes_created` serves the read as today
- `application/ports.ts`: `counts` takes `purpose`; `EmailSendCounts` comments say what is per
  purpose. `application/email-codes.ts`: `sendUnderLimits` passes `outgoing.purpose`
- `adapters/db/email-codes.repo.ts` calls the new function; `adapters/db/email-codes.memory.ts`
  counts the same way
- Contract: only the `when` text of `rate_limited` on the four code routes changes ("5 sign up
  codes to this address ..."), then `pnpm contract`. `resendTooSoon` keeps its code; its `when`
  becomes "A code of this kind was asked ..."
- `business_isolation.sql`: the new function joins the `jovi_api` list

## Existing test that must change

B391 has the line "Given 5 codes of any purpose went to Dani's address in the last hour, when she
asks for an account deletion code, then she gets 429 rate_limited". It asks for the very block
B411 removes. Its test in `account.routes.test.ts` is replaced by the first two delete lines of
`acceptance.md`: 5 delete codes still refuse, 5 of another purpose do not. No other test changes.
The build adds a "changed by B411" note to the B132 shape (limits "across all purposes") and to
that B391 line.

## Touches

- Folders: `apps/api/src/modules/identity`, `packages/shared/src/contract` (identity, texts only),
  `apps/api/openapi.yaml`, `supabase/migrations` (one new file), `supabase/tests`,
  `supabase/AGENTS.md`
- Tables: none changed; function `identity.email_send_counts` (new overload, reads
  `identity.email_codes`)

## Out of scope

- **The day cap can still block everyone, a delete code too**: three IPs can use up the 50 of a
  day. B132 choice 2 accepted this for the pilot and names the fix, a reserved share. A share for
  `account_delete` is a security choice for Edan
- A code by SMS to delete a phone-only account, with SMS login (B31)
- A different limit for resets by username, or for email changes per person
- Dropping the old `email_send_counts`
