# Acceptance: Edit business details (B113)

Each line becomes one test with the same words. Tests are written before code.

## Read

- [x] Given an owner, when they get their business details, then they see id, name, phone and time zone
- [x] Given a business with no phone, when the owner gets its details, then phone is null

## Change

- [x] Given an owner, when they change the name, then the answer and a new read show the new name and the phone and time zone stay
- [x] Given an owner, when they send a phone typed as "(214) 555-0106", then it is saved and answered as "+12145550106"
- [x] Given a business with a phone, when the owner sends phone null, then the phone is cleared
- [x] Given an owner, when they change the time zone to "America/Chicago", then the board's Today and Closed use Chicago days from the next read
- [x] Given an owner, when they send the same values again, then they get 200 with the same business
- [x] Given an owner changed the name, when the audit log is read, then it has one update row by the owner naming the changed column, with the old and new name masked

## Errors

- [x] Given an empty body, when the owner sends it, then they get 400 `validation_failed` and nothing changes
- [x] Given a name of only spaces or over 80 characters, when sent, then 400 `validation_failed`
- [x] Given a phone that is not a valid number, when sent, then 400 `validation_failed`
- [x] Given a time zone "Mars/Base" or "+05:00", when sent, then 400 `validation_failed`
- [x] Given a time zone the runtime knows but the database does not, when sent, then 400 `validation_failed` and nothing changes
- [x] Given a removed (soft deleted) business, when its owner reads or changes it, then 404 `not_found`

## Permissions

- [x] Given a tech of the business, when they read or change its details, then they get 403 `permission_denied` and nothing changes
- [x] Given the owner of business A, when they read or change business B, then they get 404 `not_found` and B is unchanged
- [x] Given a signed-in person with no business, when they read or change a business, then they get 403 `no_business`
- [x] Given the database function, when a caller without `business.manage` in that business calls it directly, then it refuses and nothing changes
- [x] Given the `authenticated` role, when it tries to update `identity.businesses` directly, then it is refused

## Out of scope

- **Address** (needs-edan): the backlog row and the web design show a business address, but
  the product-spec `businesses` table has none. Where it shows (receipts? messages?) and its
  shape (one line or parts) is a product decision
- **Logo** (needs-edan): no storage bucket pattern exists yet (B67 close photo, the first
  bucket, is not built), and the reference has no logo. Comes after B67 with its own spec
- **Phone screen**: no approved mobile design for "Business settings" (Design missing, Edan).
  The web form is B103
- Review link (B127 uses a Google Place ID), default split (B110), job types (B112)
- Showing the details on messages and receipts (B126 and the messaging items read them)
