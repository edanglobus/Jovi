# Acceptance: Integration base

Each line becomes one test with the same words. Tests are written before code.

## The list of apps

- [ ] Given a made-up app added as one adapter and one list entry, when it is connected, sent an event and gets a webhook, then all work with no change to routes, tables or other modules
- [ ] Given two made-up apps of one group, when a job changes, then both get it through the same port
- [ ] Given apps that connect in each of the three ways, when an owner asks for the list, then each has its name, group, what it does and its connections
- [ ] Given an app with no keys here or switched off, when it is listed or started, then it is not there and the answer is 404, and its waiting items wait
- [ ] Given an app that needs a plan feature the business doesn't have, when it is started, then 403 `feature_off`

## Job events

- [ ] Given a business with no live connection, when its jobs change, then no job event is written
- [ ] Given a new job of a business with a live connection, when it is saved, then one `JobCreated` waits in the outbox, in the same transaction
- [ ] Given a saved job, when its time, length, address, tech, type, notes or customer changes, then one `JobChanged` names what changed
- [ ] Given a saved job, when only something else changes or nothing does, then no `JobChanged` is written
- [ ] Given a job, when its status moves by any path (app, link, take back, cancel, close), then one `JobStatusChanged` has the old and the new status
- [ ] Given a job, when it is soft deleted, then `JobStatusChanged` says `deleted`
- [ ] Given any job event, when its payload is read, then it has no name, phone, address, note or money
- [ ] Given one event delivered twice, when the listener reads it, then both have the same id
- [ ] Given a change that rolls back, when the outbox is read, then it has no event
- [ ] Given a receipt asked under the old name `JobDone`, when the new release runs, then it is sent once
- [ ] Given `architecture.md`, when its event names are compared with the code, then every one exists

## One queue item per integration

- [ ] Given two integrations that listen to one event and one fails, when the event is delivered, then the other's item still runs and is not repeated by the failure of the first
- [ ] Given a listener that throws, when an event is published, then the later listeners still run and the event is tried again
- [ ] Given no working connection, when the item runs, then it ends with no vendor call

- [ ] Given a vendor that says "too many calls" until a time, when other items of that connection are due, then they wait until then with no call and no lost try, and another business's items run

## Webhooks

- [ ] Given a right signature, when a webhook arrives, then one queue item is added and the answer is 200
- [ ] Given the same event id again, when it arrives, then the answer is 200 and nothing is added, also when both arrive at once
- [ ] Given one message with events of two businesses, when it arrives, then each business gets its own item, found by the vendor's account id
- [ ] Given an event for an account nobody connected, when it arrives, then the answer is 200, it is skipped and the others in the message are not
- [ ] Given a vendor that tests the address first, when it does, then the app's own answer is sent. Given an app without one, when GET is called, then 404
- [ ] Given a wrong signature, a time over 5 minutes old, or an unknown connection, when it arrives, then the answer is the same 401 and nothing is saved
- [ ] Given one changed byte or space in the body, when it arrives, then it is refused
- [ ] Given an unknown provider, when it arrives, then 404. Given a body over 1 MB, then 413
- [ ] Given the database is down, when it arrives, then 503
- [ ] Given a webhook, when the logs are read, then they have no body, signature or key
- [ ] Given a saved event id older than 30 days, when the daily cleanup runs, then it is deleted

## Connections

- [ ] Given an owner, when they start and finish a sign in, then the connection is active and the answer has no secret
- [ ] Given a sign in started by one person, when another person finishes it, then 409 `connect_expired` and nothing is saved
- [ ] Given a finished, or a 10 minutes old, sign in, when it is finished again, then 409 `connect_expired`
- [ ] Given a pasted key the vendor refuses, when it is sent, then 422 `connect_refused` and nothing is saved
- [ ] Given a saved connection, when the row is read in the database, then the secret is not readable, and it does not open in another row
- [ ] Given a new sealing key, when an old connection is used, then it still works and is sealed with the new key
- [ ] Given a token that ends in under 5 minutes, when two calls use it at once, then it is renewed once and both work
- [ ] Given the vendor says the access is gone, when it is used, then the status is `broken`, the secret is gone and one `ConnectionBroken` is written
- [ ] Given a vendor time-out, when it is used, then the status stays `active` and the item is tried again
- [ ] Given a broken connection, when the owner connects again, then the same connection is active
- [ ] Given a connection, when it is disconnected, then its secret, name and account id are gone even when the vendor does not answer
- [ ] Given a person who leaves or deletes their account, or a business that closes, when it is saved, then their secrets are gone

- [ ] Given a connection that starts to work or is repaired, when it is saved, then one `ConnectionReady` is written
- [ ] Given a business with one account of an app, when it connects a second account, then both are active. Given the same account again, then 409 `already_connected`
- [ ] Given an account live in one business at an app with one shared webhook address, when another business connects it, then 409 `already_connected`
- [ ] Given settings that don't match the app's schema, when they are saved, then 422
- [ ] Given a vendor that gives a new renewal key each time, when a token is renewed, then the new key is saved before the token is used

## Record links

- [ ] Given a job already linked to a vendor entry, when it is sent again, then the same entry is updated and no second link is made
- [ ] Given our own change that comes back from the vendor, when it is read, then it is known as ours and nothing changes
- [ ] Given a link, when its connection is deleted or its customer is erased, then the link is gone

## Paid check

- [ ] Given a text to a customer and no texts left in the plan, when it is sent, then the vendor is not called
- [ ] Given a vendor that surely refused, when a text fails, then its count is given back. Given a time-out, then it is not
- [ ] Given a module that takes the raw SMS port, when types are checked, then it does not compile
- [ ] Given address search, when it uses the shared check, then today's maps tests pass unchanged

## Trial (by hand, `pnpm trial`)

- [ ] Given Stripe's test mode, when the trial runs, then connecting by key, sending twice and one signed message each make exactly one result
- [ ] Given a test Google Calendar, when the trial runs, then sign in, a renewed token, an entry made, changed and deleted, and disconnecting work
- [ ] Given access taken away at Google, when the connection is used, then it is `broken`
- [ ] Given dev, staging or prod, when the list of apps is read, then the two trial apps are not in it

## Permissions

- [ ] Given a tech, when they list, then a business's apps and connections are not there, and when they start, finish, paste a key for, change or disconnect one, then 404
- [ ] Given an owner of business A, when they use a connection of business B, then 404
- [ ] Given one person's own connection, when the owner lists connections, then it is not there
- [ ] Given a person whose right was taken away after `start`, when they finish, then 404

## Out of scope

- Any real vendor for users, and its screens. The trial is ours only
- The fuller SMS port (send-once key, failure reasons): comes with the SMS integration
- Import of old records, rules for changes on both sides, outgoing webhooks, a public API and Zapier (shape.md, "Later")
- An error alert service (Sentry): own row
- Moving today's cross-module reads in SQL, and the folder cleanup
