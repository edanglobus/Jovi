# Shape: Owner board: Open now, Today, Closed (B20)

> 2026-12-14: the owner web is now its own app, `apps/web` (ADR 0016). Notes here about an
> "owner web build" of this Expo app no longer apply.

## Scope

F7 on the owner's phone (and owner web, same screen). The owner's Today tab shows what needs
them (jobs no tech took yet), what is moving (taken jobs), what comes later today, and what
closed today with the day's revenue. Days follow the business time zone, never the phone's or
the server's. Design: `design/mobile/owner-companion-today-and-dispatch/` (Today / Default) and
its state pictures in `design/mobile/states-today-and-dispatch/` (Empty, Loading, Error,
Offline).

## Routes

| Method | Path        | Access         | Errors                                                            |
| ------ | ----------- | -------------- | ----------------------------------------------------------------- |
| GET    | `/v1/board` | `job.view_all` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |

- Query: `businessId`. Answer 200:
  `{ timeZone, day, openNow: BoardJob[], today: BoardJob[], closed: BoardJob[], revenueCents }`.
  `BoardJob` = `{ id, status, urgent, scheduledAt, jobType: { name, icon }, techName, since,
  offeredTo, amountCents }`: no address, phone or customer (the board does not need them).
  Later: `number` (B155), `techId` (B149) and `customerName` (B121, only with `customer.view`,
  spec `2026-12-15-1150-board-row-details`); still no address or phone
  `since` is when the job was made (not taken), last moved (taken) or closed (closed)
- Read through `jobs.board(business)`, a definer function granted to `jovi_api`. It refuses
  (42501) a caller without `job.view_all`, checked live. Day bounds come from the business's
  `time_zone` (`identity.business_time_zone`, bounds worked out in `jobs.board_at`), so "today" and "closed today" never use the server's day
- Names come through identity's door `identity.member_name(business, person)` and offer counts
  through dispatch's `dispatch.open_offer_tech_ids` (a module reads only its own tables)

## Decisions (autopilot, small and reversible)

- **Lists**: Open now = live, not closed, and its time has come (now, or scheduled at or before
  now); the screen splits it into "Needs your attention" (new, offered) and "In progress"
  (accepted, on the way, arrived). Today = not closed and scheduled later today. Closed = closed
  today (done and canceled). Later days belong to the calendar (B23)
- **Revenue** = sum of amounts of jobs done today (canceled jobs have none), the same rule as
  monthly analytics (F9)
- **Live by asking every 4 seconds** while Today is on screen and the app is in front (TanStack
  Query `refetchInterval`, stopped in the background). This meets "under 5 s" with no new vendor
  path: Supabase Realtime would need the app to read tables with RLS (today the API decides) or a
  push channel per business. Easy to swap later behind the same hook
- **Many businesses** (ADR 0010): one board per business where the person has `job.view_all`,
  sorted by id; a business name header waits on names (`GET /v1/me`, B80). A person who also
  accepts jobs somewhere keeps their offers list below
- **Minutes** are counted on the phone from `since`, refreshed with each read: "4 min", "1 h 5 min"
- **Lost access** (403, 404): the held board goes, asking stops, and the board leaves memory
  once off screen (`gcTime: 0`)
- **Job type icons** are not drawn yet: the app has no icon set (same as New job tiles)
- **Cards are read-only for now**: Choose a tech and Resend need the member list route (B79);
  tapping a card opens nothing until an owner job screen exists
- **Empty**: "No jobs in this view" with Create a job (opens New job)

## Out of scope

- Choose a tech, Resend, job actions menu, owner job detail (B79 and later rows)
- Area name on the card (B62), map of free techs, cash techs hold (B89)
- Unanswered offer alert (B22), calendar (B23), filters across businesses (B41)
