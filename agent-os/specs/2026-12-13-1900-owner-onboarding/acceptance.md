# Acceptance: Owner onboarding API (B07)

Sources: `reference/v0-acceptance.md` F18 ("A new owner who finishes signup sees ready job types
from the trade pack they chose"), `reference/product-spec.md` F18 (name, time zone, trade pack,
default split 35%), 8.4 (ids made on the device), 8.6 (owner holds every action, deny by default,
limited DB user). Database lines become pgTAP in `supabase/tests/owner_onboarding.sql`; API lines
become vitest in `apps/api/src/modules/identity/`.

## Database

- [x] Given a signed-in person with a verified phone and no business, when they create a business, then it is saved with its name, time zone and default tech percent
- [x] Given a new business, when it is created, then the creator is its active owner and the owner role holds every permission
- [x] Given a new business, when it is created, then it has a technician role with only job.accept, job.update_status and job.close
- [x] Given a person with no identity user yet, when they create a business, then their identity user is saved with their verified phone
- [x] Given a business created by this person, when they create it again with the same id, then the answer is the saved business and nothing changes
- [x] Given a business of another person, when someone creates a business with its id, then the answer is id taken and nothing changes
- [x] Given a person without a verified phone, when they create a business, then the answer is phone not verified and nothing is saved
- [x] Given a removed person, when they create a business, then the answer is phone not verified and nothing is saved
- [x] Given a time zone name Postgres does not know, when a business is created, then the answer is unknown time zone and nothing is saved
- [x] Given an owner of a new business, when the locksmith pack is loaded, then the business has its job types with fields
- [x] Given a business that already has the pack, when it is loaded again, then no job type is added twice
- [x] Given a person who can't manage the business, when they load a pack into it, then the database rejects it
- [x] Given an owner of another business, when they load a pack into this one, then the database rejects it
- [x] Given the onboarding functions, when their grants are checked, then only the API role can run them
- [x] Given an owner who loads a pack, when the audit log is read, then each new job type has a row naming them
- [x] Given a tech of the business, when they read job types, then they see their business's job types only

## API

- [x] Given a signed-in person, when they post a business with the locksmith pack, then they get 201 with the business and its job types
- [x] Given no default tech percent in the body, when the business is created, then it is 35
- [x] Given a time zone that does not exist, when the business is posted, then the answer is 400
- [x] Given an empty name or a percent above 100, when the business is posted, then the answer is 400
- [x] Given an id another person used, when the business is posted, then the answer is 409 business_id_taken
- [x] Given a person without a verified phone, when the business is posted, then the answer is 409 phone_not_verified
- [x] Given the same body sent twice, when the second answer comes, then it is the same business
- [x] Given no token, when the business is posted, then the answer is 401
- [x] Given the locksmith pack, when it is checked, then it passes the trade pack schema, its keys are unique and no type has a price

## Out of scope

- Screens (B11, B12), invites (B08), editing job types or the business, a second pack
