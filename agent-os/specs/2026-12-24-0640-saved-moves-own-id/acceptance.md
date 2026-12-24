# Acceptance: saved moves and photos are only for the caller's own job, the saved list stays tidy (B577, B578)

Each line becomes one test with the same words. Olive owns the business and works as a tech
(`job.view_all`), Ann and Mike are techs.

## API: a move (B577)

- [ ] Given Olive's own job, when she moves it with her id as `techId`, then it moves
- [ ] Given a job that is Mike's now, when Olive moves it with her id, then 409 `job_tech_changed`, and its status, events and outbox are as before
- [ ] Given Mike's job that is already on the way, when Olive sends on the way with her id, then 409 `job_tech_changed`
- [ ] Given Mike's job, when Olive moves it with no `techId`, then it moves, as today
- [ ] Given Mike's arrived job, when Olive sends on the way with her id, then 409 `illegal_status_change`
- [ ] Given Olive's own job, when she moves it with her id in upper case, then it moves

## API: a photo (B577)

- [ ] Given Olive's own job, when she starts a photo with her id as `techId`, then she gets a link
- [ ] Given a job that is Mike's now, or nobody's, when Olive starts a photo with her id, then 409 `job_tech_changed`, no row is saved and nothing is signed
- [ ] Given Mike's job, when Olive starts a photo with no `techId`, then she gets a link, as today
- [ ] Given Olive's pending photo of a job that went to Mike, when she starts it again with her id, then 409 `job_tech_changed` and the row stays pending
- [ ] Given Olive's finished photo of a job that went to Mike, when she starts it again with her id, then 409 `attachment_id_taken`, and finish answers the photo

## Phone: own id (B577)

- [ ] Given Olive's own job, when she taps the next step, then the body has her id as `techId`, with and without a point
- [ ] Given a move, a photo and a close saved with no network, when they are sent later, then each body has the list owner's id as `techId`
- [ ] Given a move and a photo saved by an older build with no `techId`, when the phone reads them, then each is sent with the list owner's id
- [ ] Given a saved move or photo that has a `techId`, when the phone reads it, then that id stays
- [ ] Given a refused move with no `techId`, when a round runs, then it is not sent again
- [ ] Given a direct move, when the API answers 409 `job_tech_changed`, then the job is read again and nothing is saved
- [ ] Given a saved move, when the API answers 409 `job_tech_changed`, then it stays as not sent, later rounds do not send it, and the next job's action is sent
- [ ] Given a saved photo, when the API answers 409 `job_tech_changed`, then it stays as not sent, its file stays, and nothing is uploaded
- [ ] Given a refused action with `job_tech_changed`, when Today shows its reason, then it says "This job is no longer yours."

## Phone: picture files (B578)

- [ ] Given two kept files and an entry that names one, when the app starts, then only the other file leaves the phone
- [ ] Given files named by a waiting, a refused and a broken entry, when the phone tidies, then all three stay
- [ ] Given a broken entry of an older build with the whole `fileUri`, or a text cut short that still has the name, when the phone tidies, then its file stays
- [ ] Given a list that can't be read (locked keychain), when the phone tidies, then no file is deleted
- [ ] Given a photo kept after the files were listed, when the start tidies, then it stays
- [ ] Given one file that can't be deleted, when the phone tidies, then the others are deleted and nothing is thrown
- [ ] Given a build without the shrinker, when the app starts or the person signs out, then nothing is tidied and nothing fails
- [ ] Given nothing waiting, when the person taps Sign out, then the phone tidies and then signs out
- [ ] Given the warning, when the person taps "Sign out and drop them", then the files of the waiting and broken entries leave the phone and a refused photo's file stays
- [ ] Given a tidy that fails, when the person signs out, then they are still signed out

## Phone: two closes of one job (B578)

- [ ] Given a broken close that can be read again and a newer waiting close of the same job, when a round runs, then the newer one is sent first
- [ ] Given that pair, when the newer one lands and the API refuses the older with `illegal_status_change`, then the older stays as not sent with its amount
- [ ] Given that pair, when the newer one waits (`internal_error`) or is refused, then the older one is not sent
- [ ] Given that pair, when the job screen asks which close waits, then it is the newer one
- [ ] Given that pair and a move of the job saved between them, when a round runs, then the move goes first, then the newer close
- [ ] Given a refused close and a photo and a newer close of the same job, when a round runs, then the photo and the newer close are sent
- [ ] Given closes of two jobs, when a round runs, then they go oldest first, as today

## Permissions

- [ ] Given Ann (no `job.view_all`) and Mike's job, when she moves it or starts a photo with her own id or Mike's, then 404
- [ ] Given a job of another business, when Olive moves it or starts a photo with a `techId`, then 404
- [ ] Given a signed-in person, when they call `jobs.file_tech` themselves, then the database refuses
- [ ] Given Ann's kept files on the same phone, when Olive's list tidies, then Ann's files stay

## Out of scope

- The web's photo at an owner close sending the tech of its form
- Requiring `techId` (waits on the minimum app version, B498)
- Tidying the folder of a person who is not signed in; the account wipe takes all of it, as today
