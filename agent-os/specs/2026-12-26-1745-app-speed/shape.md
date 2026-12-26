# Shape: app speed

Edan, 2026-12-26: "see how you can make the app performance better in rendering and in general, dont
break logic, follow encapsulation" and "also measured button clicks and response time for things?"

No contract, route, screen or database change. What a person sees is the same, sooner.

## What was slow, measured

| Where                          | Before                                      | After                              |
| ------------------------------ | ------------------------------------------- | ---------------------------------- |
| One database call of the API   | 7 trips to the database                     | 3 trips                            |
| Open Today (owner)             | 229 ms                                      | 131 ms                             |
| Jobs search                    | 213 ms                                      | 107 ms                             |
| On my way / Arrived            | 197 / 195 ms                                | 92 / 91 ms                         |
| Close a job                    | 648 ms                                      | 307 ms                             |
| Send a job to a tech / accept  | 551 / 371 ms                                | 263 / 178 ms                       |
| Save a new job                 | 290 ms                                      | 134 ms                             |
| Making one date / money format | 47 / 27 µs for each row and field           | under 1 µs once made               |
| Point of On my way and Arrived | a new GPS reading each time, up to 5 s wait | none when one of the last 15 s fits |

API times are medians on one machine with 12 ms added to each trip to the database. They compare before
and after; they are not times of the real dev API. Real tap times need an iPhone build.

## Behaviour

1. **Database** (`platform/db.ts`): `begin`, the role with the person's claims and limits, and the first
   query go out together. The database runs them in order, so the first query already runs as `jovi_api`
   with row security. A refused setup fails the whole call
2. **Param types** (`platform/param-types.ts`): the transaction pooler can't keep prepared statements
   (`prepare: false` stays), so the driver asked for the types of a query's params each time. The API
   remembers the types by SQL text (never the values), at most 2,000, and forgets them on an error
3. **Formats** (`@jovi/shared` `format/kept-formats.ts`): one `Intl` format for each set of options
4. **Saved session** (`auth/held-storage.ts`): the session read from the secure store is held in memory
   while the app runs. Every save and sign out goes to the secure store first. "Nothing saved" is not held
5. **Jobs list**: waits for the business's time zone, a small read, not for the month's numbers
6. **On my way and Arrived**: a reading the phone took in the last 15 s and good to 100 m is used as "the
   point of that moment" (`../2026-12-14-2355-status-gps`). No tracking is added: nothing is read
   between taps
7. **Pressed look**: share choices, their − and +, and calendar days change while a finger is on them

## Left for later

- Pressed look of sheets and rows in screens that open pull requests change (dark mode, job types)
- Typing in Jobs draws each row again; phone lists that make their own `Intl` formats
- React Compiler: screens read `new Date()` while they draw, so it could freeze a clock. Not worth the
  risk now
- `inlineRequires`: 705 to 546 modules at start but no time won
- Cloud Run sleeps when nobody uses it, so the first call after a pause is slow. Costs money: Edan's call
