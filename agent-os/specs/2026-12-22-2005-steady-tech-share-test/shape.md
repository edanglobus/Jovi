# Shape: Steady tech share web test (B409)

## Scope

`apps/web/src/features/setup/job-type-tech-share.dom.test.tsx` times out at 5 s under load, and the
tests after it fail too. Make it steady, and keep one timeout to one test. Test code only: no
product behavior, route or text change. B362 (#648) fixed its neighbour and left this file out.

## Cause

1. **The timeout**: as in B362, the first test pays for the first load of the whole router.
   Time in `open()`, in ms, on 4 CPUs (16 busy loops for "under load"):

   | Step          | First test, alone | Next test, alone | First test, under load | Next test, under load |
   | ------------- | ----------------- | ---------------- | ---------------------- | --------------------- |
   | `loadPage`    | 144               | 27               | 461                    | 169                   |
   | Sign in       | 8                 | 3                | 23                     | 40                    |
   | Import router | 1070              | 24               | 3932                   | 189                   |
   | First render  | 85                | 33               | 901                    | 433                   |

2. **The tests after it**: Vitest gives up on a timed-out test but its code runs on. Its `open()`
   is still inside React's `act` when the next test starts its own. After two overlap, pages
   no longer draw: 22 of the 25 failures in one run are "expected 0 rows to be at least 3"

## Decisions

- Import the router at the top of the test file, as B362 did
- Each wait and press goes through `step()`: a test out of time (Vitest's `signal`) starts no new
  step, and `afterEach` waits for the running one before the next test starts
- No higher timeout, retry, skip or changed check
- The helper stays in this file. The other files that open the router have no such guard

## Result

| File                  | Runs with all 26 passing | First test       |
| --------------------- | ------------------------ | ---------------- |
| Before, 16 busy loops | 2 of 4                   | 4.5 s to timeout |
| After, 16 busy loops  | 12 of 12                 | 0.8 to 1.3 s     |
| After, 32 busy loops  | 3 of 3                   | 1.8 to 2.3 s     |

One timeout, forced by holding the first test's sign in for 5.5 s (not committed): before, 25 of 26
tests fail. After, only that one. A timeout forced later, between presses, failed only its own
test before and after.
