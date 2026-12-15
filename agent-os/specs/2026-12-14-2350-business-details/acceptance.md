# Acceptance: Edit business details (B113)

Each line becomes one test with the same words. Tests are written before code.
Lines marked (171) come from issue #171's decision (address in parts, logo is B148) and the B113
backlog row as PR #173 changed it.

## Read

- [x] Given an owner, when they get their business details, then they see id, name, phone and time zone
- [x] Given a business with no phone, when the owner gets its details, then phone is null
- [x] (171) Given a business with no address, when the owner gets its details, then address is null

## Change

- [x] Given an owner, when they change the name, then the answer and a new read show the new name and the phone and time zone stay
- [x] Given an owner, when they send a phone typed as "(214) 555-0106", then it is saved and answered as "+12145550106"
- [x] Given a business with a phone, when the owner sends phone null, then the phone is cleared
- [x] Given an owner, when they change the time zone to "America/Chicago", then the board's Today and Closed use Chicago days from the next read
- [x] Given an owner, when they send the same values again, then they get 200 with the same business
- [x] Given an owner changed the name, when the audit log is read, then it has one update row by the owner naming the changed column, with the old and new name masked
- [x] (171) Given an owner, when they send an address in parts (street, unit, city, state, ZIP, country), then it is saved in those parts and answered the same way
- [x] (171) Given an address without a unit, when the owner sends it, then unit is null
- [x] (171) Given a business with an address, when the owner sends address null, then the address is cleared
- [x] (171) Given an owner changed the address, when the audit log is read, then the address columns are named and their values masked

## Errors

- [x] Given an empty body, when the owner sends it, then they get 400 `validation_failed` and nothing changes
- [x] Given a name of only spaces or over 80 characters, when sent, then 400 `validation_failed`
- [x] Given a phone that is not a valid number, when sent, then 400 `validation_failed`
- [x] Given a time zone "Mars/Base" or "+05:00", when sent, then 400 `validation_failed`
- [x] Given a time zone the runtime knows but the database does not, when sent, then 400 `validation_failed` and nothing changes
- [x] (171) Given an address missing its street, city, state or ZIP, or a country that is not a 2-letter code, when sent, then 400 `validation_failed` and nothing changes
- [x] Given the database function, when it gets a name that is blank after trimming or over 80 characters, then it answers `invalid_name` and nothing changes
- [x] (171) Given the database function, when it gets an address missing a part or with a part too long, then it answers `invalid_address` and nothing changes
- [x] Given a removed (soft deleted) business, when its owner reads or changes it, then 404 `not_found`

## Permissions

- [x] Given a tech of the business, when they read or change its details, then they get 403 `permission_denied` and nothing changes
- [x] Given the owner of business A, when they read or change business B, then they get 404 `not_found` and B is unchanged
- [x] Given a signed-in person with no business, when they read or change a business, then they get 403 `no_business`
- [x] Given the database function, when a caller without `business.manage` in that business calls it directly, then it refuses and nothing changes
- [x] Given the read function, when a tech, the owner of another business or a person with no business calls it directly, then it refuses with 42501
- [x] Given the read function, when grants are read, then only `jovi_api` may run it
- [x] Given the `authenticated` role, when it tries to update `identity.businesses` directly, then it is refused

## Out of scope

- **Logo**: its own item, B148 (issue #171), after B67's Storage bucket pattern. B113 keeps
  text fields only
- **Address check by a map or postal service** (USPS, Google): parts are checked for shape only
- **Phone screen**: no approved mobile design for "Business settings" (Design missing, Edan).
  The web form is B103
- Review link (B127 uses a Google Place ID), default split (B110), job types (B112)
- Showing the details on messages and receipts (B126, B125's email footer and the messaging items
  read them)
