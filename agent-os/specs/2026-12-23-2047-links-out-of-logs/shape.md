# Shape: links-out-of-logs

Backlog: B534 (#816) and B555 (#828). The links in customer emails need no login, so whoever reads our logs
could open them. And the "emails stopped" alert must not fire for one mistyped address.

## 1. Link tokens (B534)

### Where a token can land

| Place                                               | Today                                                                                     | Here             |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------- |
| Cloud Run's request log, `requestUrl`               | Full URL: `/e/`, `/r/`, `/logo/`, `/email/unsubscribe/`                                   | Left out         |
| The same log, `referer`                             | The pages say `no-referrer`, but a 404 or 429 there does not (the browser's favicon call) | Left out         |
| The API's own request line (`http/context.ts`)      | Route pattern only (`/e/:token`), with method, status, time, `requestId`                  | Nothing to do    |
| Error lines and `ErrorReporter` (Sentry is a no-op) | Route pattern only                                                                        | Nothing to do    |
| Invite link                                         | `/join#t=...`: a browser never sends what is after `#`                                    | Nothing to do    |
| Exports, photos, invoice PDFs                       | Signed links on Supabase's address, not ours                                              | Nothing to do    |
| Sign up, reset, email change                        | Codes in a POST body, no links                                                            | Nothing to do    |
| Cloud Trace (samples Cloud Run requests)            | May hold the URL                                                                          | Known gap, below |

### Design

`infra/terraform/bootstrap/logs.tf`: one `google_logging_project_exclusion` `link-tokens` per environment.
It drops the lines from the `_Default` sink, so they are never stored:

```
log_id("run.googleapis.com/requests")
(httpRequest.requestUrl=~"<link>" OR (httpRequest.referer=~"<link>" AND httpRequest.requestUrl=~"<favicon>"))
NOT httpRequest.requestUrl=~"<dot segment>"
```

- `<link>` is `(?i)^https?://[^/]+/+(e|r|logo|email/unsubscribe)/`: `//e/<token>` is a 404, but still a token
- **The caller writes the referer**, so it counts only when the call is for `/favicon.ico`. Else a made-up
  `Referer: https://x/e/` would hide any `/auth` or `/v1` call, with its IP. Nothing else sends it: the
  pages say `no-referrer`, have their CSS inside and no fonts or scripts, and a 404 or 429 there is JSON
- **The caller writes the path too**: our server runs `/e/../auth/password-logins` as `/auth/password-logins` (tried), so a path
  with a `.` or `..` part stays in the log, also as `%2e` (the server answers those 400 today)
- The pattern starts at the host: `/v1/businesses/{id}/logo/{id}/finish` also holds `/logo/`
- The path list is one local. A test reads the contract: a new page with a token that is not on
  the list fails, and so does a `/v1` or `/auth` route the filter would hide
- **No replacement line**: the API already logs each of these requests, with the token cut out
- What we lose on these paths only: the caller's IP and browser, and requests that never reached the API
  (Cloud Run's own 429 or 503). The Cloud Run metrics still count those
- The rest of the request log stays as it is. No `/v1` query holds a name, phone or address (searches are POST)

### Who applies it

The rule needs `logging.exclusions.create`: only `logging.admin` and `logging.configWriter` have it, and no CI
identity has either. So it goes in `bootstrap`, in the apply #837 already asks Edan for. Until then nothing
changes in the cloud. The plan then says 9 to add instead of 6 (3 more if the alert is on already, and the
3 alerts change).

## 2. The reason on email failures (B555)

- `email_code_send_failed`, `invite_email_send_failed` and `email_change_notice_failed` get `reason`:
  `rejected`, `not_allowed` or `unavailable` from the email port, `too_slow` as today, else `failed`. Never the
  vendor's text, never an address. `platform/email-failure.ts` reads it by shape, next to `notRetriedReason`
- The alert's filter leaves out `reason` `rejected` for every line, as one last line:
  `NOT jsonPayload.reason="rejected"`. True also when a line has no `reason` (the cap lines)

### A bad `EMAIL_FROM` still alerts

| What is wrong                       | Resend answers                | Reason today  | Now                      |
| ----------------------------------- | ----------------------------- | ------------- | ------------------------ |
| Not an address                      | (the API refuses to start)    | -             | -                        |
| Domain not verified, or a wrong key | 401 or 403                    | `not_allowed` | the same                 |
| Resend dislikes the `from`          | 400 or 422                    | `rejected`    | `not_allowed`: it alerts |
| One bad `to` address                | 400 or 422, naming `` `to` `` | `rejected`    | the same: no alert       |

So `integrations/email/resend.ts` reads the answer of a 400 or 422: `rejected` only when its message names
the quoted `to` field, or it is JSON without a message. Any other message, or an answer we can't read, may be
our side: `not_allowed`. If
Resend changes its words we get an email too many, not silence. Both reasons are "don't retry", so nothing
else changes. The message is read, never kept.

## Known gaps

- **A link typed in another way** stays in the log: `/%65/<token>` opens the same page as `/e/<token>`, and so does
  one with a `/../` added. Our emails never write it so, only somebody who already has the link can
- **Our own bad input** (`checkMessage`: a wrong `replyTo`, unsubscribe link or file) is `rejected` too, so no
  alert. Its tests ask for that since the port was made, and it is about one email, not an outage
- **Cloud Trace**: Cloud Run traces a sample of requests by itself and it can't be set. Google's docs don't
  say if the span holds the URL (their label list has `/http/url`, "complete HTTP request URL"). No filter
  exists for it. Check by hand on dev; if it shows the token, turn the Cloud Trace API off (we don't use it)
- Lines stored before the apply stay up to 30 days
- A mailbox that does not exist is accepted by Resend and bounces later: not seen here

## Our defaults

- **Leave out only the token paths**, not the whole request log: the rest is useful for IPs and 5xx
- **`/logo/` too**: the least secret of the four, but it is a sealed token like the others
- **No off switch**: `disabled = true` or removing the block is one line
- Not picked: a changed `_Default` sink (`google_logging_project_sink`, takes over all its settings), a
  Logging role for `tf-apply` (that goes around the person who decides on access), tokens moved after `#`
  (needs script on pages that must work without it, and one-click unsubscribe can't)

## Sources (read 2026-12-23)

- https://docs.cloud.google.com/run/docs/logging (request logs: only an exclusion leaves them out)
- https://docs.cloud.google.com/logging/docs/reference/v2/rest/v2/projects.exclusions (acts on `_Default`)
- https://docs.cloud.google.com/logging/docs/access-control and .../view/logging-query-language
- https://docs.cloud.google.com/run/docs/trace and https://docs.cloud.google.com/trace/docs/trace-labels
- https://resend.com/docs/api-reference/errors, https://github.com/resend/resend-node/issues/286 (`to` wording)

## Touches

`infra/terraform/bootstrap`, `infra/README.md`, `apps/api/src/integrations/email`, `apps/api/src/platform`
(`email-failure.ts`), `apps/api/src/modules/identity` (log lines only), `agent-os/standards/global/logging.md`,
`scripts` (tests). Tables: none. API routes: none. Web files: none.
