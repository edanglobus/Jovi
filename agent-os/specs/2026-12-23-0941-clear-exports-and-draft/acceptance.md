# Acceptance: Exported files and the New job draft leave the phone (B489)

Source: backlog B489, product-spec 8.6 (cache wiped on sign-out), F12, v0-acceptance F1 (draft comes
back). Each line becomes one test with the same words (vitest, fake file system, storage map, fake
timers). Dani and Mike are two people on one phone.

## Exported files, after sharing

- [x] Given an export was shared, when 5 minutes passed since the sheet closed, then its file is gone from the cache, and not before
- [x] Given the share sheet is still open, when more than 5 minutes pass, then the file stays
- [x] Given a sheet is open, when the same export is made again, then both files exist, and removing one leaves the other
- [x] Given the share fails, when it ends, then the file is removed at once and the screen still gets the error
- [x] Given a write or download fails, when it ends, then no part of the file stays and the screen still gets the error
- [x] Given each place that exports (History, a settle-up, an export ready notice, Download my data), when it shares, then its file is in the exports folder of the person signed in
- [x] Given a file name that could point to another folder (a slash, a backslash, only dots or empty), when it is written or downloaded, then the file stays in its own folder with a safe name

## Exported files, left behind

- [x] Given files left by a crash or by a sheet that never closed, when the app starts, then all are gone, whoever is signed in
- [x] Given `.xlsx` files in the cache root and a `my-data` folder from an older build, when the app starts, then they are gone and every other file in the cache stays
- [x] Given nothing was exported, when the app starts or the person leaves, then nothing fails
- [x] Given a file can't be removed, when the person signs out, then the sign out still ends, only the error's name is logged, and the next app start removes the file

## Exported files, when the person leaves

- [x] Given shared files and a sheet still open, when Dani signs out, her session ends by a 401 or Mike signs in, then all her files are gone at once
- [x] Given a refreshed session of the same person, when it arrives, then no file is removed
- [x] Given Dani pressed Export, when she leaves and Mike signs in before the answer lands, then no file is written and no share sheet opens
- [x] Given Dani's file is being written or downloaded, when she leaves before it is done, then the file is removed and no share sheet opens
- [x] Given Dani's account is deleted, when the wipe runs, then all her exports are gone (History, settle-ups, notices, Download my data) and Mike's stay

## New job draft

- [x] Given drafts of Dani in two businesses, when she signs out, then both are gone from the phone before the sign out ends
- [x] Given Dani's unsent draft, when the app is closed and opened again with her signed in, then it comes back
- [x] Given Dani's session ended by itself, when she logs in again within 24 hours, then her draft comes back
- [x] Given Dani's session ended by itself, when Mike signs in, or is signed in at app start, then her draft is gone and his stays
- [x] Given a draft older than 24 hours, when the app starts, signed in or not, then it is gone without New job being opened
- [x] Given a draft whose saved time is later than now (clock turned back), when the app starts or New job opens, then it is gone
- [x] Given a refreshed session of the same person, when it arrives, then the phone's storage is not read
- [x] Given Dani's draft can't be removed when Mike signs in, when his session refreshes, then the wipe runs again and it is gone
- [x] Given New job is open with a draft, when Dani signs out and the closing form saves, then nothing is written
- [x] Given a save is on its way, when Dani signs out, then the draft is gone after both end
- [x] Given a draft can't be removed, when Dani signs out, then the sign out still ends and the next wipe removes it
- [x] Given a draft saved by an older build, when New job opens and Dani signs out, then it is gone
- [x] Given Dani's account is deleted, when the wipe runs, also at an app start with nobody signed in, then her drafts are gone and Mike's stay

## Permissions

- [x] Given an owner or a tech, in business A or B, when they leave the phone, then the same wipes run with no role and no business id

## Out of scope

- A warning at sign out that a draft will be lost: a product decision
- Files the other app saved; photos and unsent job actions (B243, B324 rules stay)
- The last used business on New job: only an id (B80)
- Web downloads: they go to the person's own folder, not to an app cache
- A real-phone test: B326 (Edan)
