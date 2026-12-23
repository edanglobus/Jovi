# Acceptance: A 401 for a held token counts (B491)

Each line becomes one test with the same words, in `session-owner.test.ts` with its servers and tabs
fakes. Row numbers are in `shape.md`. Sources: B491, B442 and B394 (backlog rows and their specs).

"A's new token held" means: owner A signed in with the box off, B's log in on its way, and
supabase-js refreshed A meanwhile. "Pressed with the flag" is as in the B442 spec.

## A refused token ends its session

- [x] Given A's new token held, when a call with it gets a 401, then the tab shows log in at once and A's session is ended at Supabase [B491, B394, row 56]
- [x] Given that 401, when B's log in then fails, then the tab shows log in and holds no token, also after a reload [B491, row 56]
- [x] Given that 401 and a call that starts before B's log in fails, when it fails, then A is never shown again [B491, row 56]
- [x] Given that 401, when B's log in (box on or off) then works, then the tab shows B, also after a refresh and a reload [B491, B394, row 57]
- [x] Given A's new token held and B's log in then failed, when a call with that token gets a 401, then the tab shows log in, also after a reload [B491, row 58]
- [x] Given a session pressed with the flag and A's new token held, when a call with it gets a 401 and B's log in fails, in either order, then the small card shows with its retry and no token is stored [B491, B442, row 59]

## A late 401 ends no one else

- [x] Given a call with A's old token on its way, A's new token held and B's log in then failed, when the call's 401 lands, then the tab shows A, also after a refresh and a reload [B394, row 60]
- [x] Given a call with A's old token on its way and a read that took that token just before supabase-js saved the new one, when the call's 401 lands before the next read, then the tab shows A [B394, B491, row 63]
- [x] Given a call with A's held token on its way and B's log in (box on or off) then worked, when the call's 401 lands, then the tab shows B, also after a refresh and a reload [B394, row 61]

## Permissions

- No line: no route, action or business data changes. Person A against person B is rows 57 and 61

## Out of scope

- Remembered sessions, and the rest of the list in `shape.md`
