# Acceptance: one rule for a lost answer, and a job by its exact number (B745)

Each line becomes one test with the same words. "May have worked": no answer, a 5xx, or a 2xx we can't read. Lines marked (guard) hold today.

## Feedback (shared steps; web and phone show the words)

- [x] Given a 5xx, when Send is pressed, then "We couldn't check that it was sent. Try again." shows and the text stays (web and phone)
- [x] Given a 5xx, when the same text is sent again, then it has the same Idempotency-Key (guard)
- [x] Given config has no API URL, when Send is pressed, then it is `failed`: nothing was sent
- [x] Given a refusal (404), then "We couldn't send it. Try again." shows and the text stays (guard)

## Logo in Settings

- [x] Given a last call that may have worked, when the logo is read again and is a new one, then the new logo shows and there is no red line
- [x] Given a last call that may have worked, when the logo read again is the old one, or that read fails, then the row says "We can't tell if this worked. Check your connection and try again." and the old logo stays
- [x] Given a Remove that may have worked, when the logo is read again and there is none, then the initials show and there is no red line
- [x] Given a Remove that may have worked, when the logo is still there, or that read fails, then the row says the same line and the logo stays
- [x] Given a file dropped before the old logo is read, when the last call may have worked and the logo read again is the old one, then the row says the same line
- [x] Given the session ends during the last call or a Remove, then the logo is not read again and there is no red line
- [x] Given such an answer, then Upload, Replace and Remove stay off until the logo is read again
- [x] Given the start or the PUT fails, or the last call is refused (409), then the row says "The logo did not upload. Try again." (guard)
- [x] Given a Remove that is refused (404), then the row says "The logo was not removed. Try again." (guard)

## Logo in setup

- [x] Given the logo's last call gets a 5xx, then step 3 says "Your logo may not be saved. Check it in Settings."

## The Jobs table by number (`searchJobsTable`)

- [x] Given job 1042 and other jobs with 1042 in the customer's phone, or "#1042" in the address or notes, when `number` is 1042, then only job 1042 is answered, and the totals count only it
- [x] Given `number` with a filter the job doesn't match, or a number no job has, then the page is empty
- [x] Given `number` is 1000, 1042.5 or over int32, then 400 `validation_failed`
- [x] Given `q: "#1042"`, then those other jobs are still found too (guard)
- [x] Given `jobs.jobs_table` called with the arguments of the version before, then it answers as before, and there is one `jobs_table` (pgTAP)

## New job

- [x] Given a filled name and one tech picked, when only the team read is refused, then the lookup is asked again, and its refusal empties the name
- [x] Given a filled name, when only the tax rate read is refused, then the same
- [x] Given one read of the form is refused, when another one is refused later, then the lookup is asked again, and its refusal empties the name

## Permissions

- [x] Given a tech without `job.view_all`, when they ask the Jobs table for a number, then 403, also for their own job
- [x] Given businesses A and B that both have a job 1042, when A's owner asks A for it, then only A's job is answered; when they ask B, then it is refused as today

Out of scope: see `shape.md`.
