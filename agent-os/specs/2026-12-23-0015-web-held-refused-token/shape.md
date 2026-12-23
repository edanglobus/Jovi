# Shape: A 401 for a held token counts (B491)

Found by reading in the review of PR 712 (B442). Builds on `2026-12-22-2004-web-session-order` (B394,
"2004") and `2026-12-22-2303-web-session-follow-ups` (B442, "2303"). Their rows and lines all stay.

No new screen, words, route, contract, table, cookie or storage key.

## The fault

All in `apps/web/src/features/auth`. A is signed in with the box off (kept in the tab). T1 is A's
token, T2 the next one of the same session. The owner's `current.session` is the token a 401 is compared with.

| Step | What happens                                                            | What the code does                                                                                                                                         |
| ---- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | B's log in starts while A is signed in                                  | `logIn` calls `tab.hold()`: what supabase-js writes goes to `held`, not to the tab                                                                         |
| 2    | supabase-js refreshes A: T2                                             | T2 goes to `held`. `tabChanged` returns at once because `tab.isHeld()`, so `current` still has **T1**                                                      |
| 3    | A page of A calls the API                                               | `read()` gets T2 from `readTab()` (storage reads `held` first), sees that it is A's and hands it out. `current` is not updated. The call goes out with T2 |
| 4    | The API answers 401 for T2                                              | `endAfter401(T2)` compares with T1: not the same, so **nothing happens**                                                                                   |
| 5    | B's log in fails                                                        | `release(true)` puts T2 in the tab. No one tells the owner: `current` still has T1                                                                         |
| 6    | Every later call goes out with T2 and gets a 401                        | As step 4, each time. A dead session stays on screen, until supabase-js refreshes again (up to an hour) or a reload                                       |

Checked on 2026-12-23 with a throwaway test on the real supabase-js and the server fakes (not
committed): after steps 1 to 6 and three more 401s the tab still showed A. After a reload the next 401 ended
it. The same with Log out pressed and the flag at `"2"`: no small card.

**The other side of it**, same cause, seen in the same run: a call sent with T1 answers 401 **after**
step 5, while T2 works. T1 is what `current` holds, so a good session is ended.

**When it can happen**: two log ins, one after the other. The first is slow, the person goes to
another page and back and logs in again; the first lands and signs A in while the second runs. Rare,
but a session the API refuses must not keep a person's data on screen.

## The rule

**The token a 401 is compared with is the newest one of this person that the tab handed out or holds.**

- A 401 for it ends the session at once, also while a log in is on its way, just like a 401 for T1
  does today: `endDead()`, so log in, or the small card once Log out was pressed (2303, change 2)
- That is a new run (or an emptied session), so when B's log in fails `release` puts nothing back.
  B's log in itself goes on: if it works, B is signed in
- Once T2 was handed out or put in the tab, a 401 for T1 is late and does nothing
- A held token of **another** person never becomes A's: check the user id, as `read()` does today

**Where**: `session-owner.ts` only, if it can. Smallest way seen: `read()` keeps in `current.session` the
token it hands out, and `logIn` does the same for what `release` puts in the tab. The builder may choose another.

## Event orders considered

| #   | What happens, in the order it lands                                                  | Result                                                                          |
| --- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| 56  | T2 held, 401 for T2, B's log in fails                                                | **New**: log in at the 401, and it stays. No token in the tab                   |
| 57  | T2 held, 401 for T2, B's log in works                                                | **New** at the 401: log in. Then B                                              |
| 58  | T2 held, B's log in fails, then a 401 for T2                                         | **New**: log in                                                                 |
| 59  | As 56 or 58, Log out pressed with the flag up                                        | **New**: small card, with the retry                                             |
| 60  | T1 sent, T2 held, B's log in fails, then the 401 for T1                              | **New**: nothing, A stays                                                       |
| 61  | T2 held, B's log in works, then the 401 for T2                                       | As today: nothing, B stays                                                      |
| 62  | T1 sent, T2 held but not handed out, the 401 for T1 lands before B's log in settles  | As today (2303, row 55): it ends. Ending too much is the safe side              |

## Out of scope

- A remembered session (box on): any 401 asks for one refresh, no token is compared
- Why a second log in may run while someone is signed in: 2004 allows it, one at a time
- Telling the page of a held token before the log in settles: calls read the token each time
