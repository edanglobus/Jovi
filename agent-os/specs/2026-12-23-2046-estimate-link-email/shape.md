# Shape: an old estimate link stops after the email is corrected (B533)

An estimate went to a mistyped address. The owner corrects the customer's email, but whoever got the first
email can still open the link, read the estimate and approve it (Known risk of `2026-12-23-1332-estimate-approve-page`).
Now a link works only while the address it was mailed to is the customer's saved email.

## The rule

The link carries, sealed, the hash of the address it was mailed to. Opening and answering compare it with the
customer's saved email **now**. Another one, or none: the link is closed. One check where the link is read, so
no write path has to remember to revoke, and a new one is covered too.

| What changes the saved email                                                            | Old link                   |
| --------------------------------------------------------------------------------------- | -------------------------- |
| Customer edit (`customers.edit`), also clearing it                                      | closed                     |
| An email saved on a job, by who creates jobs or at the close                            | closed                     |
| Undo of a job a tech added, when it takes the email away or changes it                  | closed                     |
| Only upper or lower case, or spaces around it (`messaging.email_hash`)                  | works                      |
| Name, phone or address of the customer; an email a tech typed that was not saved (B435) | works                      |
| Corrected back to the first address                                                     | works again, if still open |
| Customer erased                                                                         | 404, as today              |

- All links of that customer follow, on every job
- **Page**: the 410 "This estimate is not open anymore" that expired and replaced links show: business name, phone,
  city and logo, nothing of the estimate or customer. Its text stays as it is, so it does not say why. A stranger can't tell why
- **Already decided**: also closed, since it shows the name, lines and price. The decision, the job's price and the
  notices stay. A repeated press shows the same 410
- **A new email works**: the hash is of the address that email is really sent to, taken in the same read
  (`messaging.estimate_email`). So a correction between the send and the listener mails the new address a good link.
  Today "send again" is a new version (`reviseEstimate`, then send); B532's Resend gets a working link the same way

## Inside

- **Token** (`estimate-token.ts`): `{k, b, e, i}`, `i` = 64 hex characters, optional. Same key and labels, still the same for
  the same version and address, so a retry sends the same body. About 270 characters, under the 700 limit. AES-GCM: the hash can't be read
- `messaging.estimate_email` also answers `inbox` (hex of `messaging.email_hash` of `to`). `EstimateTarget`, `estimateUrl`
  and the two repos carry it on
- The hash can be guessed back: never logged, answered by a route or put in an error (as `jobs.estimate_inbox`)

## Races

`jobs.decide_estimate` checks again, last, before it saves: it takes the customer's row (`customers.lock_customer`, order job, estimate,
customer, as the rest), then compares. A miss answers the new outcome `email_changed`; the API reads the page again and shows 410.

- Correction first: the answer waits, then changes nothing. Answer first: it stands, and the owner sees it
- The same press again, after the decision, is compared too, without the lock: nothing is written, the decision stays
- Only a job still open gets that far, and `customers.erase` refuses those before it takes a job: no deadlock

## Database (one migration, `20261224020000_estimate_link_email.sql`)

No table, column or backfill. Start from the newest texts:

- New `messaging.still_sent_to(business, customer, inbox) returns boolean`, granted to no one: true for a null `inbox`, else equal
  to the hash of `customers.email_of`; false when there is no email
- `messaging.estimate_email` (`20261224000000`): plus `inbox`
- `messaging.estimate_page` (`20261224000000`): third argument `inbox text default null`; `closed` when it no longer matches,
  after the `not_found` checks
- `jobs.decide_estimate` (`20261223000000`): fourth argument `inbox text default null`, as above
- The last two are dropped and made again (new argument), same grants: `jovi_api` only, 42501 with a caller. Say the `DROP` in the PR;
  no data goes. Update their names in `business_isolation.sql`

**Deploy**: the API before this one calls with two and three arguments and works as before; it ignores the extra `inbox`.

## Contract

No route, input, status or word changes. Only the `summary` of `showEstimate` adds "or mailed to an address that is
no longer the customer's" (pages are not in `openapi.yaml`).

## Our defaults

- Links mailed before this ships have no hash and work as today, until they expire. Breaking them would hurt real customers
- Clearing the email closes the link too: the owner says that address is not the customer's
- A customer who only changed address loses the old link as well. The page says to call or use the latest email

## Known limits

- The provider took the first email but its answer was lost, and the email was corrected before the retry: Resend refuses the same
  key with another body, so the new address gets nothing. Fixed by B532: the key
  changes with the address (agent-os/specs/2026-12-23-2155-estimate-email-failed)
- The same happens to a send whose answer was lost during the deploy: the new API retries it with a changed body (the
  link now carries the hash) under the same key
- While the old API still runs, a corrected email does not close links: it sends no hash and mails links without one
- `customers.re_erase` locks the customer before the jobs, the other way round. It runs only in a restored copy, before
  customers use it, so it can't meet an answer

## Out of scope: next rows

- After a correction the estimate still says "sent" and nobody is told to send it again. Tell the owner on the customer edit or the estimate
  (web files are in open PR #842)
- Receipt links and invoice emails after a correction
