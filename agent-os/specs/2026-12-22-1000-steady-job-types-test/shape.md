# Shape: Steady job types web test (B362)

## Scope

`apps/web/src/features/setup/job-types.dom.test.tsx` times out at 5 s in the CI quality job.
Make it steady under CPU load. Test code only: no product behavior, route or text change.

## Cause

The first test in the file pays for the first load of the whole router. `open()` imports
`../../router`, which transforms and runs every page of the app, inside the first test's 5 s.
Later tests load a fresh copy too (`loadPage` resets modules), but the transforms are done.

Time in `open()`, in ms, on 4 CPUs (16 busy loops for "under load"):

| Step          | First test, alone | Next test, alone | First test, under load | Next test, under load |
| ------------- | ----------------- | ---------------- | ---------------------- | --------------------- |
| `loadPage`    | 146               | 35               | 965                    | 136                   |
| Sign in       | 13                | 4                | 57                     | 14                    |
| Import router | 1144              | 30               | 5476                   | 175                   |
| First render  | 59                | 12               | 316                    | 1                     |

When the first test times out, its unfinished `open()` runs on into the next tests, so one timeout
can fail all 34. CI shows both: 1 of 34 failed (runs 50985880092, 50986308524, 50991846057) and
34 of 34 failed (run 50982709103). In the first three, the other setup files' slowest tests took
1.4 to 2.8 s.

## Decisions

- Import the router at the top of the test file, so its first load is part of loading the file,
  which has no 5 s limit. Each test still resets modules and loads its own copy
- No higher timeout, retry, skip or changed check
- The other setup tests keep their imports: they have the same first load but stay under 5 s in CI

## Result

The file run again and again with 16 busy loops on 4 CPUs, another clone's checks at times running:

| File                      | Runs with all 34 passing | First test       | Slowest test |
| ------------------------- | ------------------------ | ---------------- | ------------ |
| Before                    | 2 of 9                   | 4.3 s to timeout | timeout      |
| After                     | 17 of 17                 | 0.7 to 2.5 s     | 2.5 s        |
| After, with 32 busy loops | 3 of 3                   | 1.9 to 2.9 s     | 2.9 s        |

One more run of each is left out: they overlapped while the file was being swapped. Both failed.
