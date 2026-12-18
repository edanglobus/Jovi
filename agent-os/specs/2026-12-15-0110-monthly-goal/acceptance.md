# Acceptance: Personal monthly goal for a tech (B159)

> Dropped by Edan (issue #199, 2026-12-18): no monthly goal in V0. B236 removes what B159 built.

Source: product spec F9 ("Tech, My month: ... personal monthly goal ring. Never sees other
techs"), 8.6 matrix ("tech own only"), `reference/v0-acceptance.md` ("A tech sees only their own
numbers in analytics"), backlog B159 ("stored per tech per business") and the approved design
`design/mobile/earnings/earnings-my-month-default.png` (approved 2026-12-13). API lines test the
route and the database functions; app lines test `features/insights/*.test.ts`.

## Set a goal (`PUT /v1/insights/goal`)

- [ ] Given a tech of the business, when they set a goal of 450000 cents, then the answer is 200 with `goalCents` 450000 and it is stored for them in that business
- [ ] Given a tech with a goal, when they set 500000, then the one stored goal becomes 500000 (no second row)
- [ ] Given a goal of 0, a negative, a fraction or more than `MAX_MONTHLY_GOAL_CENTS`, when the tech sets it, then the answer is 400 `validation_failed` and nothing is stored
- [ ] Given a body with no or a wrong `businessId`, when the tech sets a goal, then the answer is 400 `validation_failed`
- [ ] Given someone not in the business (or no longer active), when they set a goal, then the answer is 404 `not_found` and nothing is stored

## Read the goal (`GET /v1/insights/month`, `myMonth.goalCents`)

- [ ] Given a tech with a goal of 450000, when they ask any month, then `myMonth.goalCents` is 450000
- [ ] Given a tech with no goal, when they ask a month, then `myMonth.goalCents` is null
- [ ] Given two techs of one business with different goals, when each asks, then each gets only their own goal
- [ ] Given a tech with a goal in business A, when they ask business B, then `myMonth.goalCents` is null (or B's own goal)
- [ ] Given an owner (analytics.view_all), when they ask a month, then `myMonth` is null as before and no goal of a tech shows
- [ ] Given a signed-in user, when they read `analytics.monthly_goals` directly, then they see only their own rows in businesses they are active in, and cannot insert, update or delete

## Goal ring (design Earnings / My month / Default)

- [ ] Given a goal of $4,500 and earnings of $3,960, when My month shows, then the card shows "88%" in the ring, "Monthly goal", "$4,500"
- [ ] Given earnings of $3,960, a goal of $4,500 and an average of 9659 cents, when the card shows, then it reads "About 6 more jobs to get there" (left over / average, rounded up)
- [ ] Given earnings at or over the goal, when the card shows, then the ring is full, the % is the real one (e.g. "112%") and no "more jobs" line shows
- [ ] Given no average (no job done yet) or earnings below 0, when the card shows, then the % is 0 or more, the ring never runs backwards and no "more jobs" line shows
- [ ] Given no goal (`goalCents` null), when My month shows, then no goal card shows and the rest of My month is unchanged
- [ ] Given scope business, when This month shows, then no goal card shows (owner tiles as before)

## Out of scope

- The "Set goal" button's screen or sheet, changing or clearing a goal in the app: design missing (see shape.md)
- Clearing a goal (no route): needs the missing design first
- Per-month goals or a goal history: one standing goal per tech per business (backlog B159)
- Owners seeing or setting a tech's goal; push or nudges about a goal
- Balance card, By business card, Ask bar, My settle-ups history (as in B144)
