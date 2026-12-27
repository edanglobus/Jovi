# Acceptance: the notice for a new job says so (B862)

- [x] Given a push of `job_changed` with text null, when it is sent, then its title is "New, changed or canceled job"
- [x] Given a tech's notification of `job_changed` for a lockout, when the phone's list opens, then its row reads "New, changed or canceled job · Lockout"
- [x] Given the web and the phone, when their words for `job_changed` are read, then both match the push title

## Out of scope

- A category of its own for a job you got, with its own words (B863, needs a migration)
