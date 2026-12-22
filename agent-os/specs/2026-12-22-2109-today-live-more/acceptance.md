# Acceptance: Today refreshes live on offers, team and business settings (B420)

Source: `reference/product-spec.md` F7 ("Live via Supabase Realtime. Same screen on the owner web").
"Signals" means: the business's `jobs.board_changes` row is cleared, the write runs, and that
business's row, and no other business's, is back. Tests: `supabase/tests/today_live_more.sql`, and
"Locks" in `apps/api/src/modules/dispatch/adapters/http/dispatch.routes.db.test.ts`.

## Offers

- [x] Given a job offered to one tech, when the owner sends it to a second tech, then the business signals
- [x] Given an open offer, when the tech passes, then the business signals
- [x] Given an open offer, when the owner sends it to the same tech again, then nothing signals
- [x] Given an open offer, when it is hard deleted, then its business signals

## Team

- [x] Given an invite, when the person joins, then the business signals
- [x] Given a tech with no jobs or offers, when the owner turns them off, then the business signals
- [x] Given a tech who is off, when the owner turns them off again, then nothing signals
- [x] Given a tech who is off, when the owner turns them on, then the business signals
- [x] Given a tech, when only their percent changes, then nothing signals
- [x] Given a tech, when their role changes, then the business signals
- [x] Given a tech with no jobs or offers, when they leave, then the business signals
- [x] Given a membership, when it is hard deleted, then its business signals

## Business settings

- [x] Given a business, when the owner changes its time zone, then it signals
- [x] Given a business, when the owner changes its settle-up day, then it signals
- [x] Given a business, when the owner changes its name, phone and address, then nothing signals
- [x] Given a business, when the owner changes its default percent, then nothing signals

## Permissions

- [x] Given a pass, a turn off and a new time zone in business A, when the owner of A reads `jobs.board_changes`, then they see A's row, and the owner of B sees none of it
- [x] Given the same, when a tech of A reads it, then they see no row
- [x] Given a person with `job.view_all` who was removed from A, when they read `jobs.board_changes`, then they see no row
- [x] Given a signed-in person, when they ask to run `jobs.signal_business_change()`, then they may not

## Locks

- [x] Given the migrations ran, when every trigger that signals is read, then each one runs at commit
- [x] Given a business from before this change with no signal row, when the migration runs, then it has one
- [x] Given a tech with two accepted jobs, when the owner turns them off while they set off on the second, in either order, then neither call is a 500
- [x] Given a job offered to two techs, one with an accepted job, when the other accepts while the owner turns that one off, in either order, then neither call is a 500
- [x] Given a job offered to a tech, when they pass while the owner turns them off, in either order, then neither call is a 500
- [x] Given a job offered to two techs, when one accepts while the owner changes the time zone, in either order, then neither call is a 500
- [x] Given a tech with an open offer, when the owner turns them off while the time zone changes, in either order, then neither call is a 500
- [x] Given a customer with two jobs, when the owner erases them while the time zone changes, in either order, then neither call is a 500
- [x] Given a signal from another write with the very same time, when a job changes, then the business still signals
- [x] Given a business, when it is hard deleted with its memberships in one transaction, then the delete is saved
- [x] Given the signal row is held past the lock limit, when a tech passes, then the answer is 503 `database_busy` and the offer is still open

## Out of scope

- The phone on Realtime: it asks every 4 seconds
- A signal for a person's name or phone, role permissions and job type names (see `shape.md`)
