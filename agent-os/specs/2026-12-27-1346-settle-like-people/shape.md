# Shape: settle up like people do (B865)

Edan, 2026-12-27: all four "human touch" ideas; this is idea 4 ("4-square.png" in the project files).

Settling up is a moment between two people, and the app shows a warning sign and "Mark $604.50 as
received?". Only words and looks change here: what is sent (`closeSettlement`, the amount seen, one
key per check), who may settle, and every failure stay exactly as they are.

## Phone and web

- **The check** says who gives whom: "Mike gives you $604.50" or "You give Mike $604.50", when to
  press ("Confirm when the money is in your hand"), and the button "Mike paid me $604.50" or
  "I paid Mike $604.50"
- **After it**: "You and Mike are square"

## Phone

- The check is a sheet from below, not a warning: the tech, the amount, and **why**: the jobs behind it
  from the jobs to settle list. The list shows only when its sum is the amount asked about, so the
  reason never disagrees with the number; five jobs, then "3 more jobs"
- After it the same sheet turns into "You and Mike are square", with the amount and Done

## Web

- Same words in the drawer (its lines are right under the check, so no second list) and in the dialog
  over Jobs to settle. "You and Mike are square" in the drawer, and as a green banner over the list

## Not here

- The three sums of the picture (paid, kept, yours): parts, refunds and corrections make them not add
  up from what the apps read. They need the API
- The tech's side of "square": their notice still says "Week closed"
