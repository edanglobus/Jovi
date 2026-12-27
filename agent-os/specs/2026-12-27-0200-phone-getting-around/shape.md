# Shape: getting around the phone app (B820 to B823)

Edan approved the pictures in `visuals/` on 2026-12-27 for that day's release ("try to do all 18"); this is numbers 5, 9, 10 and
17 of the list. No API, table, permission or price changes.

## One way back (B820)

- `BackPage` in `features/shell` is `TabPage` with `usePageBack(parent)` for its `back`: the page really behind this one and its name. Owner job
  opened from Today says "Today", from the calendar "Calendar"
- `pageNames` in `page-back.ts` has a name for each route a page can be opened from. A page named by its content (a tech, a job) says "Back"
- Nothing behind (a link or a push): the page's own parent, by name, and it opens that
- History, a month, Settle-ups, One settle-up, My settle-ups, a tech's balance, Question a line, Past job, Job types and Help get
  the frame of the new pages: `TabPage` with the way back, a title, one line. The small gray word over the title goes: Back
  says it. What is under the header stays as it is (B644, B645)
- A month: Export to Excel moves beside Filters and Closed, as next to the title it cut the title from its line
- A tech's balance: the title is the tech, the line under it the settle-up day, the card says "Owes you"
- Notifications, a customer, a business and Owner job had the frame already but a fixed word: they use the hook too

## Today while it loads, and one Try again (B821)

- The first read shows the page's shape: Needs you and Your techs with gray rows. A tech sees the shape of Next job. It is read
  aloud as one line, as today
- Two or more parts that can't load give one note on top, with one Try again that asks all of them. One part that fails says so in its own place

## Jobs for someone in no business (B822)

The Join a team card of Today, in place of an empty page.

## A bell and a count (B823)

- A bell at the end of Today's title opens Notifications. With a picture behind the title (the street, a scene) it
  stands right after the title: at the end it hid the mascot's face
- The red number is the unread ones of the newest 25 (the API has no count): "9+" from ten. Read when Today comes to
  the front and every minute there. A failed read shows the bell without a number
- The Jobs tab has the number of its own Needs you chip (`needsYouJobs`): late, no tech, not closed, unpaid. So the number is what Jobs
  shows after the tap. Today's Needs you also counts questions and balances, which are not in Jobs
- Only for someone who sees every job of the business Jobs shows. A tech's offers are on Today, not in Jobs, so a tech has no number
  there; the bell counts the offer's notice
- Refused (403, 404): no number

## Out of scope

The blue New job button and buttons in general (another thread), the tech's job pages, marking all notifications read.

## Touches

`apps/mobile/src/features` (`shell`, `today`, `board`, `search`, `notifications`, `money`, `history`, `settle-ups`, `past-job`,
`business-settings`, `help`, `customers`, `owner-job`), `apps/mobile/src/app/(tabs)`, `packages/ui/src/components`.
