# Acceptance: A pressed push opens its job (B389)

Each line becomes one test with the same words (vitest, fake `PushDevice`, session and front). The
source is in brackets: `VA` v0-acceptance, B-numbers their approved specs, `phone` a fact in
`shape.md`, `default` an autopilot default there. Proven on fakes only until B326.

## What a tap opens

- [x] Given each category, with and without `job.view_all`, when a push with a job is tapped, then the same screen, job and business open as for its row in the notification center [VA F17]
- [x] Given a tech, when a `job_offer` push is tapped, then the offer screen of that job and business opens and no answer is sent [VA F17; B361]
- [x] Given a tech, when a `job_changed` push is tapped, then the job screen of that job and business opens [VA F17]
- [x] Given an owner, when an `invoice_email_failed` push is tapped, then the owner's job screen opens; a `job_taken` push opens Today [B451; B74]
- [x] Given a push with no job, when it is tapped, then the notification center opens [default]
- [x] Given a category this build does not know, when its push is tapped, then Today opens with a job, and the notification center without one [B511]
- [x] Given `data` that is missing, text, or has a missing or wrong `notificationId`, `businessId`, `userId`, `jobId` or `category`, when it is tapped, then nothing opens and nothing throws [phone data is not trusted, B361]

## When it opens

- [x] Given the app was killed, when a tap starts it, then the target opens once, after the session is known and Today has replaced the start route [VA F17; phone]
- [x] Given the app is in the background or the phone locked, when a push is tapped, then the target opens only once the app is in front [phone]
- [x] Given the app is in front, when a push is tapped, then the target opens at once [VA F17]
- [x] Given a tap long before the app is ready, when it gets ready, then the target still opens [default: no time limit]
- [x] Given the same tap comes from the listener and as the kept response, or a push is pressed twice, when they are read, then the target opens once [phone]
- [x] Given two different pushes tapped before the app is ready, when it gets ready, then only the newest opens [default]
- [x] Given any tap, when it is read, then the kept response is cleared and a restart of the reader opens nothing [phone]
- [x] Given Accept or Can't on an offer push, when it is pressed, then the tap reader opens nothing and clears nothing [B361]
- [x] Given a tap on an offer push, when the offer button reader gets it, then it opens nothing and clears nothing [B361]
- [x] Given a build without `expo-notifications`, when the app starts, then no tap is read and nothing throws [B359]

## Where it lands

- [x] Given the target is already on top for the same business, when it opens, then it replaces that screen; the same job of another business opens above it [B361]
- [x] Given Today or the notification center is on top, when that is the target, then nothing is opened again [no second copy]
- [x] Given any other screen is on top, when the target opens, then it opens above it [B74: as the inbox]

## Marked read

- [x] Given a tap that opens a job target, when it opens, then the notice is marked read once [B74]
- [x] Given a tap that opens the notification center, when it opens, then the notice is not marked read [default]
- [x] Given marking read fails, when a push is tapped, then the target still opens and only the error's name is logged [B74; `standards/global/errors.md`]

## Shown while the app is open

- [x] Given the app is open, when a push for the signed-in person arrives, then it is shown [backlog B389]
- [x] Given the session is still loading, or `data` this build can't read, when a push arrives, then it is shown [default]
- [x] Given the person changes while the app runs, when the next push arrives, then the rule uses who is signed in now [VA Security]
- [x] Given a push arrives in front, when it is shown, then no screen opens by itself [default]

## Permissions

- [x] Given another person is signed in than the push was for, when it is tapped, then nothing opens and nothing is marked read [VA Security]
- [x] Given another person, or nobody, is signed in, when a push arrives in front, then it is not shown [VA Security]
- [x] Given nobody is signed in, when a push is tapped, then nothing opens, also after a later log in [VA Security]
- [x] Given a tap waits, when the session ends or another person signs in before it opens, then it never opens [VA Security]
- [x] Given `data` with extra fields such as actions, a role or a path, when it is tapped, then they change nothing: rights come from the session [B361]
- [x] Given any tap or arrival, when it is handled or fails, then no id, push text or token is logged [B73]

## Wiring

- [x] Given the root layout, then taps and the shown-in-front rule run for the whole app run, beside the offer buttons [phone: a tap can arrive signed out]

A job that is no longer theirs is for the screens, which already have those lines: B361 (offer
gone), B244 (job canceled) and B187 (owner job).

## Out of scope

- Owner notices that open Today: change to Owner job or Past job (done in `2026-12-24-0925-owner-notices-open-job`, B584)
- An in-app banner of our own, refreshing screens when a push arrives, a badge count
- Android buttons with the app closed (#660), web, real phones with live keys (B326)
