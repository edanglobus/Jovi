# Acceptance: email footer, one-click unsubscribe, suppression list (B125)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B125; ADR 0020 point 4 (business name as sender, unsubscribe link, business
address in the footer, unsubscribed gets no review request, receipt still goes); product spec F6
and Security ("email unsubscribe and business address on customer emails (CAN-SPAM)");
B113 business address (issue #171); B123 port (`unsubscribeUrl` headers); B124 saved email;
standards `security/input-and-data.md` (no personal data in URLs or logs), `global/config.md`.

## Token

- [ ] Given a business and an email, when a token is made and read with the same secret, then it gives the same business and the email lower case and trimmed
- [ ] Given a token, when it is read, then the email does not appear in it in any form (plain, lower case, base64url)
- [ ] Given a token with one character changed, when it is read, then it is null
- [ ] Given a token made with another secret, when it is read, then it is null
- [ ] Given "v1.", an empty string, a token without "v1." or one over 700 characters, when it is read, then it is null and nothing throws
- [ ] Given the same business and email twice, when two tokens are made, then they differ and both read back

## Config

- [ ] Given EMAIL_PROVIDER=resend and no EMAIL_LINK_SECRET, when config loads, then it fails naming EMAIL_LINK_SECRET
- [ ] Given EMAIL_PROVIDER=resend and no PUBLIC_API_URL, when config loads, then it fails naming PUBLIC_API_URL
- [ ] Given an EMAIL_LINK_SECRET under 32 characters, when config loads, then it fails naming EMAIL_LINK_SECRET and the message does not contain the value
- [ ] Given a PUBLIC_API_URL that is not https, when config loads, then it fails naming PUBLIC_API_URL
- [ ] Given the fake and no EMAIL_LINK_SECRET or PUBLIC_API_URL, when config loads, then it loads and unsubscribe links start with https://api.jovi.invalid/email/unsubscribe/
- [ ] Given .env.example and the Terraform stack, when names are compared with the API schema, then EMAIL_LINK_SECRET and PUBLIC_API_URL match (existing drift tests stay green)

## Footer

- [ ] Given a business with a name and address and a receipt email, when it is prepared, then the message is ready with senderName the business name, the given to, subject and idempotencyKey
- [ ] Given a ready message, when its text is read, then it ends with the footer: business name, street and unit, city region postal code, country, "You get this email because you gave your email to <name>." and "Unsubscribe: <link>"
- [ ] Given a business address without a unit, when the footer is made, then the street line has no comma or empty unit
- [ ] Given html, when the email is prepared, then the html ends with the same footer and an unsubscribe link, and a business name with < > & " is escaped
- [ ] Given no html, when the email is prepared, then the message has no html
- [ ] Given a ready message, when its unsubscribeUrl is read, then it is PUBLIC_API_URL/email/unsubscribe/<token> and the same link is in the footer, and the token reads back to this business and address
- [ ] Given a ready message, when the fake sender sends it, then it is accepted (checkMessage passes) and kept with the unsubscribe link
- [ ] Given a business with no address, when any email is prepared, then it is skipped with reason no_address
- [ ] Given an address on the business's list, when a review_request is prepared, then it is skipped with reason suppressed
- [ ] Given an address on the business's list, when a receipt is prepared, then it is ready (a receipt still goes)
- [ ] Given " Dana@Example.COM " on the list as dana@example.com, when a review_request to it is prepared, then it is skipped with reason suppressed
- [ ] Given a removed business, when an email is prepared, then it is skipped with reason not_found

## Unsubscribe pages

- [ ] Given a good token, when the link is opened (GET), then it answers 200 HTML with the business name and one Unsubscribe button that posts to the same path, and nothing is saved
- [ ] Given a good token, when the button is pressed (POST), then it answers 200 HTML "You are unsubscribed" with the business name, and the address is on that business's list
- [ ] Given a good token, when a mail app POSTs "List-Unsubscribe=One-Click", then the address is on the list
- [ ] Given an address already on the list, when POST is sent again, then it answers the same page and the list has one row
- [ ] Given a changed token, a token from another secret or a malformed token, when GET or POST is sent, then it answers 404 HTML "This link does not work" and nothing is saved
- [ ] Given a token of a removed business, when GET or POST is sent, then it answers 404 HTML "This link does not work" and nothing is saved
- [ ] Given the database is down, when POST is sent, then it answers 503 HTML "Try again in a minute"
- [ ] Given a POST body over 1 KiB, when it is sent, then it answers 413 and nothing is saved
- [ ] Given a business name with <script>, when the page is shown, then it is escaped
- [ ] Given any page answer, when its headers are read, then it has text/html utf-8, Cache-Control no-store, Referrer-Policy no-referrer, X-Robots-Tag noindex and the CSP with default-src 'none' and frame-ancestors 'none'
- [ ] Given an unsubscribe request, when the request log line is written, then it has the route pattern and not the token or the address
- [ ] Given the API app, when its routes are listed, then they are exactly the contract routes plus the page routes

## Database

- [ ] Given messaging.email_hash, when it gets " Dana@Example.COM " and "dana@example.com", then both hashes are the same 32 bytes
- [ ] Given an unsubscribe, when the row is saved, then it holds the email hash and no address
- [ ] Given a customer erased (B59) after an unsubscribe, when a review_request to that address is prepared, then it is still skipped with reason suppressed
- [ ] Given messaging.email_suppressions, when the audit column check runs, then email_hash is listed as personal
- [ ] Given a row on the list, when anyone updates or deletes it, then it is refused

## Permissions

- [ ] Given business A's token, when it is used, then only A's list gets the address and business B's review_request to the same address is still ready
- [ ] Given a user of business B, when they call messaging.email_context for business A, then it is refused
- [ ] Given a tech of business A without customer.view, when they call messaging.email_context for A, then it is refused (derived, review)
- [ ] Given a removed business, when messaging.email_context runs, then it is refused like a foreign one (no probing ids) (derived, review)
- [ ] Given an owner of business A (customer.view), when they read messaging.email_suppressions, then they see A's rows only
- [ ] Given a tech of business A without customer.view, when they read messaging.email_suppressions, then they see no rows
- [ ] Given the authenticated role, when it calls messaging.unsubscribe_email, messaging.unsubscribe_target, messaging.email_context or identity.business_for_email directly, then it is refused (jovi_api only; business_for_email to no one)
- [ ] Given the authenticated role, when it inserts into messaging.email_suppressions directly, then it is refused

## Out of scope

- Sending any email and who sends what (B126 receipt, B127 review request, B128 on the way)
- Whether "on the way" (B128) emails skip unsubscribed addresses: ADR 0020 names only review
  requests (skip) and receipts (still go). Question for Edan (needs-edan), before B128
- Showing the owner that emails are skipped because the business has no address, and an owner
  screen of unsubscribed addresses; resubscribe or removing a row
- A separate consent checkbox: giving the email in the optional field (B124, hint in B133) is
  the consent ADR 0020 point 4 asks for
- Reply-to the business email (no business email field yet)
- Bounce and complaint webhooks; Resend account, domain, real secrets (B129)
- Translations of the pages (English, US pilot)
