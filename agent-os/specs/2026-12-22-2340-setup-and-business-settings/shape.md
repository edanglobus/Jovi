# Shape: setup and business settings

Asked by Edan on 2026-12-22: restyle the onboarding like a professional designer, and give one place
to edit later what was set up. Design approved by Edan the same day. Pictures:
`design/v4/onboarding/`, Figma 393:6589. Look: Ledger v4.4 (`../2026-12-22-0100-ui-shift-v4/shape.md`).

Today: the web asks a name and phone, shows a job type table and an invite. The 35% tech share is saved
without asking. The phone has no setup at all. Editing is one drawer on the web and loose links on Me.

## The five steps (web and phone)

| Step  | Asks                                                                                                    | Saves on Continue                                           |
| ----- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1     | Trade: locksmith, plumbing, electrical, heating and air, garage doors, appliance repair, something else | nothing yet                                                 |
| 2     | Business name, phone, logo (optional)                                                                   | `createBusiness` with the trade pack, then phone, then logo |
| 3     | Ticks for job types, usual price from and to (optional), add your own                                   | archive the unticked, edit prices, add new ones             |
| 4     | Techs or alone; the default tech share                                                                  | `setBusinessSplit` when they have techs                     |
| 5     | The shared invite form, with Skip for now                                                               | the invite                                                  |
| Ready | Shows what was set up. Create your first job, or Go to Today                                            | nothing                                                     |

- "I work alone" hides the share, skips step 5 and goes to Ready
- **Continue** is always bottom right on the web and full width on the phone. **Back** keeps what was typed
- The business exists after step 2. From then on the trade can't change, so step 2 has no Back, and
  **Finish later** goes to Today. The Get started card takes over from there
- Steps 3 to 5 act on the business in the `businessId` search, as today (B291)
- The step is in the address, so a reload stays on the step. A step 3 to 5 link with no business goes home
- A logo that fails to upload never blocks setup: one line, and the owner can add it in Settings
- The time zone comes from the device and the settle-up day is Friday, both without a question. Both can be
  changed in Settings
- Continue on step 4 counts as "Check your job types and split" in Get started, also when nothing changed
  (today only a save counts, `../2026-12-22-1329-get-started/`). This needs a small API change

## Web layout

The log in layout (`design/v4/login`): form on the left, a warm panel on the right that shows what the answer
changes. Step 1 the job list, step 2 the receipt, step 3 New job, step 4 a $300 job split, step 5 the message,
Ready the Get started card. It is a picture with live words, hidden from screen readers. Under 900 px the
panel is hidden.

B322: the trade tiles of step 1 load with `import()`, so their icons (`JobTypeIcon`) stay out of the first load.

## The example money

"A $300 job with $40 in parts" is worked out by the shared split rule (`@jovi/shared`), never by new
math in a screen. If the rule is only in the API, move it down a level first. It is a picture of the rule, not a
job: nothing is saved from it.

## Settings

- **Web, Settings > Business** (replaces the Business details drawer and its button). Rows: logo, name,
  phone, address, Google reviews; tech share, settle-up day, Team; time zone. Edit opens the row in place, one at
  a time, with Save and Cancel. Team is a link to the Team page
- **Web, Settings > Job types**: the table, and one job type in the shared side panel (B374). Add job
  type opens the same panel empty. Get started's first step opens this tab, not setup
- **Phone, Me**: one row per business the person can manage. It opens Business settings, which replaces
  the loose Job types, Settle-up day and Invite links
- Changing the default share says who has their own share and keeps it, and that it counts for jobs closed from now on
- Only a person with `business.manage` sees these rows; `team.manage` for shares

## Small choices (Claude's, easy to change)

- One trade per business. A second trade is added as job types by hand
- Trade packs hold no prices, as the locksmith pack: prices differ too much by city
- "Something else" starts with an empty list and step 3 opens with one empty line
- Share buttons move by 5; any whole percent can be typed

## Out of scope

Billing, business hours, tax, trade shown or changed in Settings, setup for techs on the web (B431),
the invite form itself (its own spec).
