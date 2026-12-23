# Acceptance: login answers the person's name

Each line becomes one test with the same words.

## API

- [x] Given a person with a name, when they ask `GET /v1/me/login`, then it answers their email, username and name
- [x] Given a person whose name is null or blank, when they ask, then `name` is null and the rest is as before
- [x] Given the real database, when a person asks, then `name` is their own `identity.users` name (read as the caller)
- [x] Given the name read fails, when they ask, then the request fails and never answers a null name
- [x] Given a person sets a username or confirms a new email, then the answer has no `name`, as before
- [x] Given an answer without `name` (an older API), when the new contract reads it, then it is still a good answer
- [x] Given an answer with `name`, when `myLoginSchema` (an installed phone app) reads it, then it gets the email and username

## Web Today

- [x] Given the name "Avi Cohen", when Today shows at 9:00 AM business time, then the title is "Good morning, Avi"
- [x] Given a name with spaces around it, then the title has its first word only
- [x] Given no name (null, missing or blank), then the title is "Good morning", never the username or email
- [x] Given the login read is loading or failed, then Today shows at once with "Good morning"; when the name arrives, the title gets it
- [x] Given a name, then the title is "Good morning, Avi" before 12:00, "Good afternoon, Avi" before 17:00 and "Good evening, Avi" after, by the business time zone (the rule of B346, unchanged), and the line under it still has the board's own day
- [x] Given no board yet, or a failed first read, then the title is "Today", with no name

## Web sidebar

- [x] Given a name, then the footer shows the avatar, "Avi Cohen" and the email under it, and no username
- [x] Given no name (null, missing or blank), then the footer shows the username over the email; with no username, the email on one line
- [x] Given Today inside the shell, then the login is read once for both

## Permissions

- [x] Given two people, when each asks `GET /v1/me/login`, then each gets only their own name
- [x] Given no session, when it is asked, then 401
- [x] Given another person logs in on the same browser, then the first person's name shows nowhere

## Out of scope

- Switching business in the sidebar (issue #641, point 1), Today / Week / Month
- Changing the name, and showing it in the phone app or on Settings > My account
