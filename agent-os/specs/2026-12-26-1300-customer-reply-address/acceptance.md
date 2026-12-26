# Acceptance: customer emails get a reply address (B722)

Each line becomes one test. All trace to Edan's answer on #829.

## Whose address (database)

- [x] Given a business with one owner, when the reply address is read, then it is the owner's login email
- [x] Given two owners, then it is the one longest in the business
- [x] Given two owners and the first has no login email, then it is the second's
- [x] Given the first owner is turned off, removed or deleted, then it is the next owner's
- [x] Given no owner with a login email, then it is null, also when a tech has one and `auth.users` holds the placeholder
- [x] Given the owner changed their login email, then it is the new one
- [x] Given a closed business, then it is null

## Permissions

- [x] Given business A and business B, when A's is read, then it is never B's owner's
- [x] Given a signed-in owner or tech, when they run `messaging.reply_address`, then it is refused with 42501
- [x] Given anon, authenticated or service_role, when they run it, then it is refused; `jovi_api` with no caller may
- [x] Given any of these roles or `jovi_api`, when they run `identity.owner_login_email`, then it is refused

## Every customer email (API)

- [x] Given an owner's login email, when the "on the way", receipt, estimate, invoice and review request emails are sent, then each has it as `replyTo`
- [x] Given no reply address, when each of the five is sent, then it goes out with no `replyTo`
- [x] Given a saved address with a line break, a display name or two addresses, when an email is sent, then it goes out with no `replyTo`, and the warning holds the business id and not the address
- [x] Given the read fails, when each of the five is sent, then nothing is sent and the error is thrown, so it is tried again; the "on the way" move is saved as not told
- [x] Given a sent invoice and then another login email, when the invoice is sent again, then `replyTo` is the new one
- [x] Given a customer email is sent, then no log line or error report holds the reply address
- [x] Given a login code, an "email changed" notice, an invite and a feedback email, when each is sent, then it has no `replyTo`

## A retry whose body changed

- [x] Given Resend answers 409 `invalid_idempotent_request`, when an email is sent, then it throws reason `already_sent`
- [x] Given Resend answers 409 `concurrent_idempotent_requests`, another name or no JSON, then the reason is `unavailable`
- [x] Given the first answer got lost and the owner's email changed, when the receipt is tried again and the port says `already_sent`, then it is marked sent, not failed
- [x] Given the port says `already_sent`, when an estimate, invoice, "on the way" or review request is tried again, then it ends as sent and nothing is reported as an error
- [x] Given the port says `already_sent` for a login code, then it counts as a failed send
- [x] Given a receipt, "on the way" or review request email, when the customer's address changed between two tries, then the key is another one; unchanged, it is the same
- [x] Given an estimate email, then its key is the same as before this change
- [x] Given a retry with the same key, then the daily cap counts it once

## Words

- [x] Given a reply address and a phone, when the estimate email is made, then text and html say "Questions? Reply to this email or call 512-555-0100."
- [x] Given a reply address and no phone, then they say "Questions? Reply to this email."
- [x] Given no reply address, then they say "Questions? Call 512-555-0100.", with no phone nothing, and never "reply"
- [x] Given any of the five emails, then no text or html holds the reply address
- [x] Given the Privacy Policy, then it says that customer emails carry the owner's login email, so the customer can see it, and replies go there, that Resend gets it, and that estimates are emailed too

## Out of scope

- An "Email for customers" setting; replies inside the app; a reply address on SMS or WhatsApp (V1)
- The invoice PDF and the receipt and estimate pages: they keep "Call"
- A word in the app that tells the owner where replies go (a new backlog row)
