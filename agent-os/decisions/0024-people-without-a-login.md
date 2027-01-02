# 0024 A person can do jobs without a login

Status: accepted (Edan, 2026-12-25, with spec 2026-12-25-2200-job-by-link)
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

## The migration (B652, db-reviewer)

A generated column reads only its own row, so the row says it itself:

1. `has_login boolean not null default true`: every row of today has an account, so no backfill
2. `login_id uuid generated always as (case when has_login then id end) stored`, unique
3. A new foreign key from `login_id` to `auth.users (id) on delete restrict`, added `not valid`, then validated
4. Only then drop today's key from `id` to `auth.users`. The primary key and every key to `identity.users (id)` stay
5. `has_login` never changes after insert (trigger): joining makes a new account, it doesn't turn this row into one

A pgTAP test shows that a row with a login still needs its `auth.users` row, and that deleting that row is still refused.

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

## Changed 2027-01-02: an open link, the first yes wins

Edan chose this on a card that named the risk. A link for anyone used to only collect names, and the owner picked. Now the first person who types a
name and phone and presses Take the job has it, and that browser sees the customer.

- **Accepted risk**: whoever gets the link passed on can take the job and see the customer's name, phone and address. The typed number is not proven, so
  a job can also land under a saved outside tech whose number a stranger typed. It never lands on a member
- **What limits it**: nothing about the customer before the yes, one winner, one browser, an end time, a notice to the owner at once with the
  name and number, and Take the job back. Details: spec 2026-12-25-2200-job-by-link, `b849.md`
- A personal link keeps its 4 digits. "A typed phone is no proof" above still holds: two businesses' people are never matched
