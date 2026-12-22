# Acceptance: Late answers touch only their session (B394, B396)

Each line becomes one test with the same words. Sources in brackets and row numbers are in `shape.md`.
"Remembered" is with "Stay logged in" on. Tab tests use a cookie jar where the last write to a name
wins, hold the late answer, and end with a refresh and a reload.

## Log out in one tab

- [x] Given owner A signed in with the box off, when A logs out and owner B logs in (box on or off) before Supabase's log out answers, then the tab shows B, also after a reload [R682 a, rows 1, 2]
- [x] Given owner A remembered, when A presses Log out twice and B logs in (box on or off) after the first answer, then log out was called once, no Supabase log out is sent for B and the tab shows B, also after a reload [R682 b, rows 3, 4]
- [x] Given owner A's log out is on its way, when a 401 ends A's session, B logs in (box on or off) and then the log out answers, then the tab shows B, also after a reload [R682 c, rows 5, 6]
- [x] Given owner A's log out is on its way, when a 401 ends A's session, B logs in remembered and then the log out answers 503 with A's new cookie, then the tab shows B, also after a refresh and a reload [B396, row 7]
- [x] Given owner A's log out is on its way, when A's session ends, A logs in again and then the old log out answers, then A's new session stays, also after a reload [B396, row 13]
- [x] Given a session kept in the tab whose access token is past its end, when the person logs out, then the tab's session is gone at once and Supabase still gets a log out for that session [B396, PS security]
- [x] Given a session kept in the tab or remembered, when a 401 ends it, then the log in page shows and `endWebSession` is not called [SR 2, replaces B118]
- [x] Given a session kept in the tab, when Supabase answers its log out 401 or 403, then it is refreshed in memory and logged out once more; a refused refresh counts as ended [SR 10]

## A late refresh in one tab

- [x] Given owner A's refresh is on its way, when A logs out, B logs in remembered and then the refresh answers 200 or 422, then the tab shows B, also after a refresh and a reload [B396, rows 8, 9]
- [x] Given owner A's refresh is on its way, when A logs out and then the refresh answers 200, then the log in page shows, also after a reload [B396, row 10]
- [x] Given owner A's refresh is on its way, when A logs out, B logs in with the box off and then the refresh answers 200, then the tab shows B, also after a reload [B396, row 11]
- [x] Given owner A's late cookie is in the browser, when B logs out, then the log in page shows, also after a reload [B396, row 12]
- [x] Given a page open whose first refresh is on its way with owner A's cookie, when B logs in (box on or off) before it answers, then the tab shows B, also after a reload [B396, rows 14, 15]
- [x] Given that page and B logged in with the box off, when B logs out, then A's remembered session was not ended [B394, row 17]
- [x] Given owner A's tab session is still opening with a token past its end, when B logs in (box on or off) and then Supabase answers A's refresh, OK or refused, then the tab shows B, also after a reload [B396, rows 18, 19]
- [x] Given owner A's tab session is still opening and Supabase never answers A's refresh, when B logs in, then B is signed in after the limit [SR 4, rows 18, 19]
- [x] Given Supabase never answers the code or the password log in's session, when the limit passes, then that log in fails and the next one works [SR 4]

## Log out always ends the cookie

- [x] Given a remembered owner whose page open failed or was late, when they log in again with the box off, reload and log out, then the log in page shows, also after a reload [B396, row 16]
- [x] Given a log in whose `startWebSession` set the cookie but its answer was lost, when the person logs out, then the log in page shows, also after a reload [B396, row 20]
- [x] Given a tab-only session with the left-over flag, when log out can't reach the API or Supabase, then the person stays signed in and the retry line shows [B396, B118]
- [x] Given a tab-only session with the left-over flag, when `endWebSession` fails, then Supabase gets no log out, so the session and the flag stay for the retry [B396, B118]
- [x] Given owner A's remembered session could not be opened and B logged in with the box off and out, when A logs in with the box off and `endWebSession` fails, then A stays signed in: B's log out said nothing of A's cookie [B396]
- [x] Given a log out with no flag whose `endWebSession` failed, when the person logs in again with the box off and it fails again, then they stay signed in and the retry line shows [B396]
- [x] Given a page open that answered 422, when a person logs in with the box off and logs out, then `endWebSession` is called with their id and the log in page shows at once, also when that call fails [SR 1, replaces B118]
- [x] Given stay logged in off in the config, when a person logs out, then no cookie route is called [B118]
- [x] Given `startWebSession` has not answered for 10 s, when the limit passes, then the person is signed in on the tab with the left-over flag [SR 4]
- [x] Given that person logs out and then the late 200 lands, then the log in page shows, also after a reload [SR 4, row 31]
- [x] Given `endWebSession` has not answered for 10 s, when a remembered person logs out, then they stay signed in, the retry line shows and a new press sends a new call [SR 4]
- [x] Given a log in with the box on, when `startWebSession` has not answered, then no one is signed in on the tab yet, and one person is told to the page once it has [B396]

## Two tabs

- [x] Given owner A in a box-off tab with a New job draft and an open form, when B logs in, refreshes or logs out in another tab, then this tab still shows A with the draft and the form, also after a reload [B394, row 21]
- [x] Given no one signed in on a tab, when B logs in with the box off in another tab, then this tab still shows log in [B394]
- [x] Given owner A in two box-off tabs, when A logs out in one, then the other shows log in, also after a reload, and its own session is ended at Supabase [B394, B390, row 22]
- [x] Given owner A in a box-off tab and a log out message of A from before that log in, when it arrives, then A stays signed in; both times are the device's clock, also after a reload [B394, SR 9]
- [x] Given a box-off session with no saved log in time, when a log out message of that person arrives, then it ends [SR 9]
- [x] Given owner A in two box-off tabs and no network, when A logs out in one, then both show log in, also after a reload [SR 8, row 33]
- [x] Given owner A in two box-off tabs and the second is still opening, when A logs out in the first and then the second's refresh answers, then the second shows log in, also after a reload, and its own session is ended at Supabase [B394, row 34]
- [x] Given a box-off tab of owner A that is still opening, when a log out message of A from before that log in or one of B arrives, then A stays signed in [B394, SR 9]
- [x] Given a tab that opened with 422, when A logs in remembered in another tab, then logs in here with the box off and logs out, then a reload shows log in [SR 1, row 29]
- [x] Given a 401 in A's remembered tab whose refresh is on its way, when A logs in remembered in another tab and the refresh answers 422, then the new log in stays, also after a reload of both tabs [SR 2, row 30]
- [x] Given owner A in a stale tab (box on or off) and B logged in remembered in another tab, when A logs out, then B's tab stays signed in, also after a refresh and a reload [B394, rows 23, 24]
- [x] Given owner A remembered and B logged in remembered in another tab, when A's tab refreshes or gets a 401, then it becomes B's with no signed-out step [B390, row 25]
- [x] Given owner A's refresh is on its way in one tab, when B logs in remembered in another tab and then it answers 200, then both tabs show B after a reload [B394, row 26]
- [x] Given owner A logged in before B in two tabs, when A's `startWebSession` answers after B's, then both tabs show B after a reload, and after B logs out a reload shows log in [B394, rows 27, 28]

## API: a cookie per session

- [x] Given a log in, when `startWebSession` answers, then Set-Cookie is `__Host-jovi_web_session.<session id>` with the flags and Max-Age of B118, and no other session's cookie is set [B396]
- [x] Given an older remembered cookie in the request, when `startWebSession` answers 200, then the older session is ended through the port and its cookie cleared; a newer one stays [B394, PS security]
- [x] Given ending an older session fails, when `startWebSession` answers, then it is still 200, the older cookie is cleared and the log line holds no token [B394, B118]
- [x] Given two cookies, when `refreshWebSession` runs, then only the newest log in is refreshed, whatever their order in the header, and the older session is ended and its cookie cleared [B394]
- [x] Given two cookies whose newest session is ended, when `refreshWebSession` runs, then it answers 422 and clears both, and the older one signs no one in [B396]
- [x] Given two cookies and Supabase Auth down, when `refreshWebSession` runs, then it answers 503 and both cookies stay [B118]
- [x] Given two cookies, when `refreshWebSession` or `endWebSession` fails with 503 after the rotation, then the rotated cookie holds its new token for an hour and the older one is ended and cleared [SR 6, row 32]
- [x] Given a cookie that ends more than 30 days and 5 minutes ahead, when a route runs, then it is cleared with no Supabase call and the newest real one is used; one 2 minutes over is still read [SR 3]
- [x] Given a cookie that ends later than `web_session_ends_at`, when `refreshWebSession` runs, then that session is ended, it answers 422 and all cookies are cleared [SR 3]
- [x] Given 100 cookies with valid names, when any of the three routes runs, then at most 5 sessions reach the port, the newest first, and the rest it would end are cleared [SR 5]
- [x] Given a cookie name that does not end in a valid uuid, when a route runs, then it is ignored and the answer is not a 500 [SR 11]
- [x] Given the old `__Host-jovi_web_session` cookie, when a route runs, then it is cleared and never used [SR 12]
- [x] Given cookies of A and a newer one of B, when `endWebSession` runs for A, then A's session is ended and its cookie cleared, and B's cookie and session are untouched [B394]
- [x] Given an older cookie of A and one of B, when `endWebSession` runs for B, then both sessions are ended and both cookies cleared [B396]
- [x] Given only B's cookie or none, when `endWebSession` runs for A, then it answers 204, sets no cookie and never calls the port [B394]
- [x] Given Supabase Auth goes down after the rotation, when `endWebSession` runs for A, then it answers 503 and A's cookie holds the new token for an hour [B118]
- [x] Given a cookie that can't be read, or whose session or person is not the one it names, when a web session route runs, then no one is signed in with it and it is cleared [B394, PS security]
- [x] Given `endWebSession` with no body or no `userId`, when it runs, then it answers 400 and no cookie changes [B394]

## Shared session store (web and phone)

- [x] Given a sign out on its way, when another person signs in before the client answers, OK or an error, then the store still says the new person is signed in [B396, R682 a]
- [x] Given a sign out on its way, when the same person signs out and in again before the client answers, then the store still says signed in [B396]
- [x] Given `start()` is still reading the saved session, when another person signs in and then the read answers, then the store says the new person [SR 7, rows 18, 19]
- [x] Given `start()` is still reading, when a "no one" event comes and then the read answers a session, then the store says signed in [SR 7]

## Permissions

- [x] Given a caller without A's cookie, when they call `endWebSession` with A's user id, then A's session stays [B394, PS security]
- [x] Given any answer of the three routes, when the logs and answer bodies are read, then no refresh token, cookie value or `Set-Cookie` header is in them [B118]

## Out of scope

- A Log out button for owners on the web (B393), log out on every device (B44)
- Two remembered people side by side in one browser: the last log in is the browser's
- Two tabs of the same session rotating one token (B118, as today)
- The phone's own Supabase client; only the shared store's check reaches it
