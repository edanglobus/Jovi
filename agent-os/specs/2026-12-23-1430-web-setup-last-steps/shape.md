# Shape: web setup, steps 4 and 5 and Ready (B472)

Parent spec, approved by Edan on 2026-12-22: `../2026-12-22-2340-setup-and-business-settings` ("The five
steps", "Web layout", "The example money"). Steps 1 to 3: `../2026-12-23-0044-web-setup-first-steps`.
Pictures: `design/v4/onboarding/web-setup-4-techs-and-share.png`, `web-setup-5-invite.png`,
`web-setup-ready.png`. No API change, no table.

Today: step 3 goes to the old invite card ("Step 4 of 4"), Skip and Done go to Today, and the 35% tech
share is saved without asking.

## Pages and addresses

Bare pages under the root route, each with `?businessId=` (B291).

| Step  | Address                                     | Needs in that business              |
| ----- | ------------------------------------------- | ----------------------------------- |
| 4     | `/setup/techs?businessId=<id>`              | `business.manage` and `team.manage` |
| 5     | `/setup/invite?businessId=<id>`             | `team.manage` (as today)            |
| Ready | `/setup/ready?businessId=<id>[&alone=true]` | `business.manage` and `team.manage` |

Missing it, or a business the token doesn't hold: Today, and no call. `SETUP_STEP_COUNT` is 5; Ready has no bars.
Step 3's Continue now opens step 4, and no longer sends `confirmGetStartedSetup`.

## Step 4, techs or alone

Two choices (radio group): "I have techs" (picked at first) and "I work alone". The share starts at what
`getBusinessSplit` answers (35% for a new business): a big number that can be typed, − and + by 5, and 30, 35, 40, 50% to
press. Whole percents 0 to 100. A wrong one: "Type a whole number from 0 to 100.", nothing is sent.

Continue, in this order:

1. With techs: `setBusinessSplit`, also when the share did not change (the owner has now said it, and the route answers a
   repeat the same). Alone: nothing
2. `confirmGetStartedSetup`, 5 seconds at most, a failure never blocks (moved here from step 3, B488)
3. With techs: step 5. Alone: Ready with `alone=true`

A failed 1 keeps the page and what was typed, with one line, and sends no confirm. **Finish later** goes to Today and sends
nothing. **Back** goes to step 3. The choice and the typed share wait in `kept.ts`, so Back, then on again, keeps them.

Picture: "A $300 job with $40 in parts" with a bar and three lines, from `exampleSplit` and `EXAMPLE_JOB` in
`@jovi/shared`, never math in the screen. A wrong typed share shows the saved one. Alone: no tech line, the same rule at 0%.

## Step 5, the invite

The shared form (`useInvite`, `InviteBody`, B479) in the step's page: Back, Skip for now, and the form's own
button ("Open WhatsApp") where Continue stands. No Finish later: Skip for now is the way on.

- **Skip for now** goes to Ready and sends nothing
- **After the send** the form's ready step stays (send another way, copy the link), as the link is shown only there. Its button is
  Continue, to Ready. No Skip and no Back to step 4 there. A resend that ended the link has Continue too
- **Back** goes to step 4. What was typed waits in `kept.ts` (never the link)
- Get started's "Invite a tech" still opens this step, so it too ends on Ready

Picture: the message as it goes out, in a phone, with the owner's name over it. "This is the message Luis gets.",
with no name typed "This is the message your tech gets." It never holds the real link. From 900 px the form's own
message box is hidden to the eye, as the picture shows the same words (screen readers skip the picture, so they keep the box).

## Ready

"You're ready, Marcus." (the name from `myLoginQuery`; none: "You're ready.") and what was set up, read from the API:

| Row           | Shows                                                   | Edit opens                |
| ------------- | ------------------------------------------------------- | ------------------------- |
| Trade         | the trade the job list came from                        | no Edit                   |
| Customers see | the business name                                       | `/settings?edit=name`     |
| Job types     | "5, 3 with prices"; none with prices: "5"               | `/settings/job-types`     |
| Tech share    | "35% after parts". Not with `alone`                     | `/settings?edit=share`    |
| Settle-up day | "Friday, our suggestion"; another day: its name         | `/settings?edit=settleUp` |
| Invited       | names of the live invites (`listInvites`). None: no row | no Edit. Never when alone |

- Settings shows one business (`viewAllBusiness`). When it is another than this one: no Edit, never a link to the wrong business
- A failed read: the error state with Try again; both ways out still work
- **Create your first job** opens New job (the new-job feature's own panel) for this business over the page; when it closes, Today
  shows. No `job.create` here: the button is not there. **Go to Today** goes to `/`

Picture: Today on a phone with the Get started card: the first step ticked, "Invite a tech" ticked when someone was invited, Start by
"Create a job". Its words are Get started's own (`dashboard.getStarted.*`).

## Settings opens a row from the address

`/settings?edit=<row>` opens that row at once. A name that is no row opens none. Only `settings-page.tsx` and
`use-open-row.ts` change, read inside the lazy page, so nothing is added to the first load.

## Autopilot defaults (Edan can change)

- Ready hides Tech share for an owner who works alone: they never answered it. The saved default stays 35%
- After a send the "Invite ready" step stays before Ready, or the link could never be copied
- "Alone" is only in Ready's address: the API has no such field, and nothing else needs it
- The trade is known only in the visit that picked it (`kept.ts`): the API does not answer a business's trade. After a reload the row is
  left out, never guessed. Reading it back would need an API change (a follow-up)

## Shared parts

| Part                                                                        | Where                                                              |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `shareOf`, `SHARE_STEP`, the example's title and money, the typed `%` field | `settings` to `features/ui`: setup may not import settings         |
| `useInvite` takes a form to start from                                      | `features/ui/use-invite.ts`                                        |
| `StepPage` with no bars                                                     | `@jovi/ui/web`: `step`, `stepCount`, `stepLabel` together optional |

`kept.ts`: step 3's Continue drops only its own rows and notes; the trade stays for Ready.

## First load

348,189 of 350,000 bytes on `pre-develop` (PR 815's number). This item adds words and two routes. PR 815 moves words
to their section, so build this on top of it. The limit is never raised. Every word key is written out
or starts with written text (`dashboard.getStarted.title.${key}`), as PR 815's build step needs.

## Existing tests that change

| File                                                      | Change                                                                                      |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `setup/job-types.dom.test.tsx`                            | Continue opens `/setup/techs`; the confirm lines move to `setup-techs.dom.test.tsx`; "of 5" |
| `setup/setup-invite.dom.test.tsx`                         | New title, subtitle, "Skip for now", Continue for Done; both open Ready                     |
| `setup/set-up.dom.test.tsx`, `set-up-logo`, `setup-steps` | "of 5", five steps, the next address                                                        |
| `router.test.ts`                                          | `/setup/techs` and `/setup/ready`                                                           |
| `settings/hooks/use-business-logo.dom.test.tsx`           | Settings now reads the address, so the test shows it in a router                            |

## Touches

`apps/web/src/features/setup`, `apps/web/src/features/ui`, `apps/web/src/features/settings` (open a row, parts move out),
`apps/web/src/routes`, `apps/web/src/router.ts`, `apps/web/src/i18n`, `apps/web/test`, `apps/web/AGENTS.md`,
`packages/ui/src/web` (`StepPage`). Tables: none.
