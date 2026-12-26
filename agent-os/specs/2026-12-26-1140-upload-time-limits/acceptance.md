# Acceptance: a time limit on file uploads and Supabase log in calls

Each line becomes one test with the same words. Limits and words: `shape.md`.

## The limit (shared)

- [x] Given a file of any size, when its limit is asked, then it is 35 s and 1 s more for each 8 KB
- [x] Given work that never ends, when its limit is over, then it fails with `NoAnswerInTime` and its request is stopped
- [x] Given work that ends or fails in time, then its own end comes, no timer is left and a good answer is not stopped

## Uploads

- [x] Given a photo or logo whose upload never ends, when its limit is over, then the web says it wasn't sent, the button is on again and the request is stopped
- [x] Given a logo whose caller can stop it too (Set up), when the caller stops it or its limit is over, then the request is stopped and never finished
- [x] Given a slow upload that ends just inside its limit, when it lands, then the photo or logo is saved
- [x] Given a close photo that timed out, when it is sent again and Storage has it already, then the job closes with it (guard)
- [x] Given a photo on the phone whose upload never ends, when its limit is over, then it is `unreachable`, so it waits for the next round, and the request is stopped
- [x] Given a slow upload on the phone that ends just inside its limit, then it is `ok`
- [x] Given a refusal from Storage whose body never comes, when the limit is over, then the upload ends too

## Supabase calls

- [x] Given a refresh that never answers, when the limit is over, then the person stays signed in, the session is still saved, and a later refresh works (web and phone)
- [x] Given a refresh whose body never comes, then the same (web and phone)
- [x] Given a code check that never answers, when the limit is over, then it says "try again", not that the code is wrong (web and phone)
- [x] Given a code send that never answers, when the limit is over, then it fails (web and phone)
- [x] Given a session from a log in that Supabase never confirms, when the limit is over, then it is not kept and no one is signed in later (phone)
- [x] Given a slow answer inside the limit, then it is used (phone)
- [x] Given a log out that Supabase never answers, when the limit is over, then it ends and the session is gone from the phone

## Words

- [x] Given a right password and a session that can't be kept, then web and phone say "We couldn't log you in. Try again.", not that it was wrong (guard)
- [x] Given a new account or a new password and a session that can't be kept, then web and phone say that the password is saved and to go back and log in

## Permissions

Nothing changes: the API and Storage decide on each call.

## Out of scope

- A progress bar; a limit that watches progress
- A sign up or reset whose API answer was lost
- Realtime and file downloads
