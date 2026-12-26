# Acceptance: safe saves on the phone, and Jobs keeps its rows

Each line becomes one test with the same words. "Killed" = the store stops doing anything after a given
write or delete; the value is then read by a new storage on the same keys.

## Saving (`chunked-storage.test.ts`)

- [x] Given a saved value, when the app is killed after any one step of saving a longer or a shorter one, then a read gives the whole old or the whole new value, at every step
- [x] Given a value on the second place, when the app is killed after any one step of the next save, then a read gives the whole old or the whole new value
- [x] Given nothing saved yet, when the app is killed after any one step of the first save, then a read gives null or the whole new value
- [x] Given a value saved by an older build (`k.count` = `3`, `k.0` to `k.2`), when it is read, then it comes back whole
- [x] Given a value saved by an older build, when a new one is saved over it, then the new one is read and no old piece is left
- [x] Given a save killed at any step, when a value is saved again, then only that value's pieces and its pointer are left
- [x] Given a piece or the pointer that can't be written, when a value is saved, then the save rejects and the old value is read
- [x] Given the new value is saved but an old piece can't be deleted, then the save resolves, the new value is read, and the next save leaves no old piece
- [x] Given a save that ends while a read is half way, then the read gives the old or the new value, never null or a mix
- [x] Given a value of 4-byte characters saved twice, then every key, the pointer too, stays under 2048 bytes
- [x] Given a pointer that is not a count, or a missing piece, when the value is read, then it is null
- [x] Given two saves and a remove started together, then they run in turn, also after one that fails

## Signing out

- [x] Given a value saved once or twice, when it is removed, then no key is left
- [x] Given a save killed at any step, when the value is removed, then no key is left, also when it was the first save
- [x] Given a remove killed at any step, then a read gives null or the whole value, and a second remove leaves no key

## Saved closes (money)

- [x] Given two closes that wait on the phone, when the app is killed at any step of saving a third, then the list opens with the two or the three

## Jobs (B557, `features/search`)

- [x] Given rows on screen, when a chip is pressed, then the same rows stay until the answer comes, then the new rows show, and no loading card in between
- [x] Given rows kept on screen, when the answer is 403 or 404, then no job stays on screen
- [x] Given a refused list, when another chip is pressed, then the loading card shows and no older row comes back
- [x] Given an empty list, when a chip is pressed, then the loading card shows, not the empty words of the new chip
- [x] Given rows kept on screen, when the answer has no jobs, then the empty card shows; when none comes, then the offline card
- [x] Given the offline or failed card after rows, when another chip or Try again is pressed, then the loading card shows and no older row comes back
- [x] Given rows kept on screen, then the jobs and total line is not shown until the answer comes
- [x] Given a late job kept on screen, then its minutes late are the same as before the press
- [x] Given rows kept on screen, when the end of the list is reached, then no next page is asked for

## Permissions

- [x] Given an owner's rows on screen, when the right to see all jobs is taken away, then none of those rows is kept
- [x] Given an owner's rows kept on screen, when the right to see all jobs is taken away before the answer, then none of those rows is kept
- [x] Given another business, time zone or day, when the list is asked again, then no row of the last one is kept
- [x] Given a tech's own list, when a chip is pressed, then their rows stay the same way and `searchJobsTable` is never asked

## Out of scope

See `shape.md`.
