# Shape: customer emails get a reply address (B722)

Edan, 2026-12-26, on issue #829: answer A, the business owner's login email. The question said that customers see that
address when they reply. Today a customer who presses Reply reaches nobody.

No API route changes, no table changes.

## What changes

- The five customer emails (on the way, receipt, estimate, invoice, review request) carry `Reply-To`: the owner's login email
- The estimate email says "Reply to this email" again
- No other email gets one: codes, "your email was changed", invites, feedback to support

## Whose address

`messaging.reply_address(business uuid) returns text`, read right before each send:

| Case                                 | Answer                                                                                  |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| One owner                            | Their email in `identity.user_logins`                                                   |
| Two owners                           | The one longest in the business (order `created_at, id`, as `platform.email_cap_owner`) |
| That owner has no login email        | The next owner who has one                                                              |
| Turned off, removed or deleted owner | Skipped. A tech's email is never used                                                   |
| No owner has a login email           | null: the email goes out as today, with no `Reply-To`                                   |
| Closed business                      | null. Its emails are skipped already (`business_for_email`)                             |
| The login email or the owner changed | The next send has the new one. Replies to an older email still go to the old address    |

- `user_logins.email` is always proven by a code, and never the `@login.invalid` placeholder (its check). `auth.users.email`
  and `identity.users` are not read
- An invoice's business name and address are frozen; its reply address is not: a reply must reach the owner of today

## Database

One migration, `20261227145000_customer_reply_address.sql`. No existing function changes, so PR 982's `receipt_email` is untouched.

- `identity.owner_login_email(business)`: the rule above. Helper: revoked from every role
- `messaging.reply_address(business)`: definer, `stable`, `search_path = ''`. Raises 42501 when `auth.uid()` is not null, so a
  signed-in person can't ask for an owner's email. Execute for `jovi_api` only

## API (`modules/messaging`)

- New `adapters/db/reply-address.ts`: `(businessId) => Promise<string | null>` with `db.asSystem`. An answer that
  `customerEmailSchema` refuses counts as null and logs a warning with the business id, never the value: a strange address must not stop a receipt
- `customer-email.ts`: type `ReplyAddress`, and `CustomerEmail.replyTo: string | null` is **required**, so a new kind can't
  forget it. `composeCustomerEmail` puts it in the message, or leaves it out when null. `prepareCustomerEmail` reads it itself
- Each of the five use cases gets a `replyAddress` dep, reads it before it composes, and passes it on. A database error throws,
  so the outbox or queue tries again. On the way: read inside `send`, so a failed try is saved as today (B686)
- **Small next to PR 982**: `ports.ts` and `receipt.repo.ts` don't change. `receipt.ts` gets only the dep, the read, `replyTo`
  and the key below. Its `line` and imports from `@jovi/shared` stay as they are
- The port, the Resend adapter (`reply_to`) and the fake carry `replyTo` already. **Header injection**: `checkMessage` refuses
  anything but one plain address, in both. It stays the last guard; the check above comes first

## A retry whose body changed

Resend keeps a key 24 hours after it took the email. The same key with another body answers 409 `invalid_idempotent_request`.
That happens when the first answer got lost and the owner changed their login email before the retry (a new business name or logo does it
today). We call it `unavailable`, try 10 times, then tell the owner it failed. The customer has the email.

- The adapter reads the 409's `name`: `invalid_idempotent_request` is the new reason `already_sent`; any other 409 (a
  `concurrent_idempotent_requests`) stays `unavailable`. `platform/email-failure.ts` knows the word
- Messaging wraps its email port once (`index.ts`): `already_sent` counts as sent, logged without a value. So the marks are
  right and no second email goes. Other modules don't: a login code with another body was not sent. There it is a failure as today
- `already_sent` must not be true for another inbox. The estimate's key has a digest of its address already, and an invoice's
  address is fixed per `emailId`. The receipt, "on the way" and review request keys get the same digest:
  move the digest of `keyOf` to a shared helper. The estimate's key stays the same byte for byte. The key given to the daily
  cap is the same one
- Not saved per try: that would be a copy of the owner's email to erase later

## Words

Estimate email, text and html, last line before the footer:

| Reply address | Phone | Line                                                   |
| ------------- | ----- | ------------------------------------------------------ |
| yes           | yes   | `Questions? Reply to this email or call 512-555-0100.` |
| yes           | no    | `Questions? Reply to this email.`                      |
| no            | yes   | `Questions? Call 512-555-0100.` (as today)             |
| no            | no    | no line (as today)                                     |

- The other four have no "call" or "reply" words today and get none
- The estimate and receipt pages and the invoice PDF keep "Call": there is no email to reply to on a page or on paper. The address is never shown there

## Privacy Policy

`content/privacy.ts`, and `LEGAL_PAGES.updated.privacy` = the day it merges:

- "Who can see it", **The customer**, after the first sentence: "These emails carry the email the
  business's owner logs in with, so the customer can see it. Replies go there." The address is in every one, not only after a reply
- **Resend**: "sends our emails, so it gets the email address, the owner's email for replies, and what the email says, with an invoice's PDF"
- "Emails" leaves out estimates, which are sent since B333: add them to the list, and to "Receipts and invoices still come"

## Docs to fix

ADR 0020 point 4: "reply-to the business email if set" becomes the owner's login email (B722, #829).

## Defaults (Edan can change)

- One owner gets the reply, not all
- No own "email for customers" setting (answer B on #829)

## Known risks

- A customer learns the owner's login email. The limits on wrong passwords are the guard, as today
- An email whose first answer was lost over a deploy has another key after it, so it may arrive twice, once
- `already_sent` rests on Resend keeping a key only for an email it accepted. That is not proven for a first try that ended
  in a 5xx or 429: if it keeps those too, an email counts as sent that never went. Check it with a Resend test key before the pilot
- Replies are not in the app, and we never see them
