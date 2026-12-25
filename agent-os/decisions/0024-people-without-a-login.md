# 0024 A person can do jobs without a login

Status: proposed (waits for Edan's yes to spec 2026-12-25-2200-job-by-link)
Date: 2026-12-25

## Context

Edan asked to send a job by link to a tech or a business without the app. Jobs, offers, the ledger and
settle-ups all name the tech by `identity.users.id`, and that id must exist in `auth.users`. An outside tech has a
name and a phone, and may never make an account.

## Decision

- `identity.users` may hold a person with no login. The foreign key to `auth.users` moves to a generated column, `login_id`: the
  person's id when they have a login, else null, still `on delete restrict`. So real accounts keep the database's own guard. `identity.outside_techs` ties the person to one business
- They have no membership, role, session or permission. What they do comes through page functions that check a link, never
  through `auth.uid()`
- One person per business: a phone typed by two businesses is two people, never matched, so neither learns about the other
- Joining the app makes a normal account. `outside_techs.joined_as` names it, reads show the past jobs through it, and the open
  balance moves with two ledger lines (kind `moved`) that sum to zero. Old lines never change

## Options not taken

- **A made-up login per outside tech**: a real account nobody asked for, with a fake email, that could be logged in to
- **A second, nullable "outside tech" column next to every `tech_id`**: every money and job read gets two cases, and one forgotten
  read is wrong money
- **Matching people by phone**: a typed phone is no proof, and it tells one business about another

## Consequences

- Jobs, money, settle-ups and Insights work without a second path
- A list that means "people who can log in" (members, push, free techs) must say so. A test checks each
- Accept, status, hand back and close are split into a core that takes the person and a door that checks who asks
- A correction after joining posts to `joined_as`
