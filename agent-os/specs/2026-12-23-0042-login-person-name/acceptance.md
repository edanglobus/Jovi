# Acceptance: login answers the person's name

Each line becomes one test with the same words.

## API

- [ ] Given a person with a name, when they ask `GET /v1/me/login`, then it answers their email, username and name
- [ ] Given a person whose name is null or blank, when they ask, then `name` is null and the rest is as before
- [ ] Given the real database, when a person asks, then `name` is their own `identity.users` name (read as the caller)
- [ ] Given the name read fails, when they ask, then the request fails and never answers a null name
- [ ] Given a person sets a username or confirms a new email, then the answer has no `name`, as before
- [ ] Given an answer without `name` (an older API), when the new contract reads it, then it is still a good answer
- [ ] Given an answer with `name`, when `myLoginSchema` (an installed phone app) reads it, then it gets the email and username

## Web Today

- [ ] Given the name "Avi Cohen", when Today shows at 9:00 AM, then the title is "Good morning, Avi"
- [ ] Given a name with spaces around it, then the title has its first word only
- [ ] Given no name (null, missing or blank), then the title is "Good morning", never the username or email
- [ ] Given the login read is loading or failed, then Today shows at once with "Good morning"; when the name arrives, the title gets it
- [ ] Given the person's local time, then the title is "Good morning" before 12:00, "Good afternoon" before 17:00 and "Good evening" after, also when the business is in another time zone
- [ ] Given the person is in another time zone than the business, then the line under the title still has the board's own day
- [ ] Given no board yet, or a failed first read, then the title is "Today", with no name

## Web sidebar

- [ ] Given a name, then the footer shows the avatar, "Avi Cohen" and the email under it, and no username
- [ ] Given no name (null, missing or blank), then the footer shows the username over the email; with no username, the email on one line
- [ ] Given Today inside the shell, then the login is read once for both

## Permissions

- [ ] Given two people, when each asks `GET /v1/me/login`, then each gets only their own name
- [ ] Given no session, when it is asked, then 401
- [ ] Given another person logs in on the same browser, then the first person's name shows nowhere

## Out of scope

- Switching business in the sidebar (issue #641, point 1), Today / Week / Month
- Changing the name, and showing it in the phone app or on Settings > My account
