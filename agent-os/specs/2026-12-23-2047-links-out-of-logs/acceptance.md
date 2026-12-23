# Acceptance: links-out-of-logs

Terraform is read as text: `scripts/link-logs.test.mjs` (new) and `scripts/email-alert.test.mjs`.

## Link tokens stay out of the request log (B534)

- [x] Given each environment, when `bootstrap` is read, then it has one log exclusion, on, in that environment's project
- [x] Given a request line whose URL is an estimate, receipt, logo or unsubscribe link (also in capitals, with a query or with two slashes), when the filter's pattern is tried, then it matches
- [x] Given the browser's favicon call whose `referer` is such a link, when the filter is tried, then it is left out too
- [x] Given a caller who sets such a link as the `referer` of any other call (`/auth`, `/v1`), when the filter is tried, then the line stays
- [x] Given a path with a dot segment (`/e/../auth/password-logins`, also `%2e`), when the filter is tried, then the line stays
- [x] Given every public page in the contract with a value in its path, when the pattern is tried, then it matches (a new link can't be forgotten)
- [x] Given every `/v1`, `/auth` and `/health` route, when the pattern is tried, then none matches
- [x] Given the filter, when it is read, then it covers only `run.googleapis.com/requests`, so the API's own lines stay
- [x] Given a call to each of these links, when the API's lines are read, then there is one request line with the route pattern and no token

## The safe reason (B555)

- [x] Given a login code, invite or change notice email that fails with `rejected`, `not_allowed` or `unavailable`, when the log is read, then its line has that `reason`
- [x] Given a failure that is not from the email port, when the log is read, then `reason` is `failed`; a reset or email change that hangs still says `too_slow`
- [x] Given any of these failures, when the line and the report are read, then neither holds the address, the code, the link or the vendor's text
- [x] Given `reason` `rejected`, when the alert's filter is read, then every line with it is left out, and a line with no `reason` is not
- [x] Given Resend answers 400 or 422 naming the `to` field, when an email is sent, then the reason is `rejected`
- [x] Given Resend answers 400 or 422 naming `from` or anything else, or with a body we can't read, when an email is sent, then the reason is `not_allowed`, so the alert fires, and the error does not hold the message

## Permissions

- [x] Given the CI identities, when their roles are read, then none is for Logging or Monitoring (already tested)

## By hand, after Edan's apply on dev

- [ ] Given a made-up link `/e/test-token` opened on dev, when the request log is searched for it, then nothing is found, and the API's own line is there
- [ ] Given `curl --path-as-is` to `/e/../auth/password-logins` on dev, when the request log is searched, then Google's line for it is there
- [ ] Given Cloud Trace on dev, when a request to `/e/` is looked up, then the token is not in it (else turn the Cloud Trace API off)

## Out of scope

- Cloud Trace itself, lines stored before the apply, bounces, web files, any apply
