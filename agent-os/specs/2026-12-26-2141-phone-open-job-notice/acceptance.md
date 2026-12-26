# Acceptance: the added job notice says the customer has an open job, on the phone (B707)

Each line becomes one test with the same words. All trace to v0-acceptance F17 and F1 (the open job warning).

## The row

- [x] Given a `job_added` notice whose customer had another open job, when the inbox shows it, then its line is the business, the time and "This customer already has an open job"
- [x] Given a `job_added` notice whose customer had no other open job, then its line is only the business and the time

## Permissions

- [x] Given a `job_added` notice with no `addedJob` (the person may not see every job there), then its line is only the business and the time
- [x] Given `job_added` notices of business A and B, and only B's customer had an open job, then only B's row says so

Out of scope: see `shape.md`.
