# Shape: safe saves on the phone, and Jobs keeps its rows (B651, B557)

Sources: the reviews of #899 (saved list) and #827 (Jobs); V0 F15 (work done offline is not lost);
`../2026-12-14-2020-tech-offline`, `../2026-12-23-1646-phone-jobs-v4`. Phone only: no API, contract, table
or new word on screen.

## 1. A save the app is killed in

`features/auth/chunked-storage.ts` removes the saved value before it writes the new one. An app killed in
between reads as "nothing saved", with no error: closes that wait to be sent (money) are gone, and after
#899 their photos go too. Everything in `deviceStorage` and the login session use this file.

**The new way.** A value has two places, and one small pointer key says which one holds it:

| Key           | Holds                                                                           |
| ------------- | ------------------------------------------------------------------------------- |
| `<key>.count` | the pointer: `3` = three pieces in the first place, `b.3` = three in the second |
| `<key>.<n>`   | the first place, exactly as builds before this one save it                      |
| `<key>.b.<n>` | the second place                                                                |

Save: (1) empty the place that is not in use, (2) write the new pieces there, (3) write the pointer, (4) empty
the other place. Steps 1 to 3 never touch the value in use, and step 3 is one write of one key, which the
keychain (iOS) and preferences (Android) do whole or not at all.

- **Older builds**: a value they saved has the pointer `3`, so it reads as it is. No move at app start
- **Emptying a place** doesn't trust a count, as a killed save left none: look from piece 0 until one is
  missing, then delete from the last to the first. So what a kill leaves always starts at 0 and the
  next save or remove finds it. Also delete up to the pointer's count, when a piece in the middle is missing
- **Remove** (sign out, account wipe, empty list): the pointer first, then both places, also with no pointer
- **A step that fails** (locked keychain): in 1 to 3 the save rejects and the old value stays, as the
  callers expect. In 4 the new value is already saved, so the save resolves; the next save or remove cleans up
- **A read while a save runs** (`hasSavedSession` beside a token refresh): after the pieces, read the pointer
  again; if it moved, read again. So it is the old or the new value, never null or a mix
- A pointer that is no such text, or a missing piece under a pointer that did not move: null, as today
- `CHUNK_SIZE` stays (500 code points, under 2048 bytes); the pointer is a few bytes

## 2. Jobs keeps its rows (B557)

`features/search`. When only the filters change (chip, search text, sheet, saved set), the rows on
screen stay until the next answer, by TanStack Query's `placeholderData`, as on the web's Jobs.

Rows are kept only when all of these hold, else the loading card shows as today:

- The rest of the key is the same: the right to see all jobs, business, time zone and today's date
- The last answer was not a refusal. A refused list must not come back under the next chip
- The last answer had rows. An empty one would say the new filter's empty words ("No jobs yet") before anyone knows

While rows are kept:

- **The line over the list** ("23 jobs", "$2,980 total") belongs to the old filter, so it is not shown
- **Minutes late** still count from when those rows were read. `dataUpdatedAt` is 0 for kept rows, which would say
  the jobs are late since 1970: keep the last time that is not 0
- The end of the list loads no next page (TanStack Query's `hasNextPage` is false then)
- A row still opens its job, and Assign and Call still work

Then the answer decides, as today: rows, the empty card, the failed card on 403 or 404, or offline.

The rule is a plain function in `jobs-read.ts` (tested with the whole screen, on the real `InfiniteQueryObserver`);
`use-jobs-list.ts` uses it and gives `isHeld`; `JobsList.tsx` only hides the line.

## Decisions (autopilot, easy to change)

- Two places and not a new number per save: nothing has to list keys, which the secure store can't do
- The first place keeps the old names, so values of older builds need no second way to read them
- Every filter change keeps the rows, not only a chip: it is one query, and the web does the same
- No "loading" words over kept rows: the pressed chip is lit at once
- No answer at all (no internet) shows the offline card: old rows under a chip that never loaded would be wrong

## Out of scope

- Going back to an older build: it can't read a `b.` pointer. Stores don't go back, and the app has no
  over-the-air updates
- Two saves of one key at the same time: callers already save one after the other
- `features/tech-job` and `features/photos` (#899), `me`, `notifications` and `shell` (#901)
