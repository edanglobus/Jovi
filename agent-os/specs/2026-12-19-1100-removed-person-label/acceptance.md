# Acceptance: "Removed person" on money and job rows (B283)

Dani was erased in Key Pro (B232): rows keep her tech id and the API answers her name as null.
Olivia is Key Pro's owner. Words come from `t("person.removed")` ("Removed person").

## The helper (each app)

- [x] Given the phone, when `personName` gets a name, then it answers that name; when it gets null, then it answers "Removed person"
- [x] Given the web, when `personName` gets a name, then it answers that name; when it gets null, then it answers "Removed person"
- [x] Given each app's source, when it is searched, then no `formerTech` key or feature-local `techName` fallback is left

## Phone money

- [x] Given Dani's balance with a null name, when Olivia opens the Money tab, then Dani's row and the "You owe" / "Owed to you" card words name "Removed person"
- [x] Given Dani's balance with a null name, when Olivia opens Dani's balance and Close week, then the title and confirm words name "Removed person"
- [x] Given a settle-up of Dani with a null name, when Olivia reads the settle-ups list, its filter chips, the one settle-up screen and its export, then each names "Removed person" and the row initial stays "?"
- [x] Given a settle-up closed by a person whose name is now null (closedBy set), when Olivia opens it, then the eyebrow reads "Closed {day} by Removed person"
- [x] Given a settle-up with no closedBy, when Olivia opens it, then the eyebrow still reads "Closed {day}"

## Phone job rows

- [x] Given a board job with Dani's tech id and a null name, when Olivia reads its in-progress line and job actions, then they name "Removed person"
- [x] Given a board job with no tech id, when Olivia reads it, then it still shows its no-tech words
- [x] Given a done job of Dani in History, when the row is shown, then its subtitle has "Removed person" where the tech name goes
- [x] Given a job with no tech id in History, when the row is shown, then the subtitle still leaves the tech out
- [x] Given a customer's job of Dani, when Olivia opens the customer card, then the job line names "Removed person"
- [x] Given a search row of Dani's job with the customer hidden, when it is shown, then it names "Removed person"

## Web money and reports

- [x] Given Dani's balance with a null name, when Olivia opens Money, then the cards, Dani's row, her drawer, her settlement history and the settle words name "Removed person"
- [x] Given an open fix request of Dani with a null name, when Olivia reads the questions line and drawer, then they name "Removed person"
- [x] Given Dani's tech pay line with a null name, when Olivia opens Tech pay, then the line reads "Removed person"
- [x] Given Dani as top tech or a by-tech line with a null name, when Olivia opens This month, then the highlight, the row (initial "R") and its drill link name "Removed person"
- [x] Given done jobs with no tech, when Olivia opens This month, then the by-tech line still reads "Unassigned"
- [x] Given Dani's tech pay line with a null name, when Olivia downloads the tech pay sheet, then its Technician cell reads "Removed person" and its numbers stay the same (API)

## Web job rows

- [x] Given Dani's job with a null name, when Olivia reads the jobs table and the job drawer, then Tech shows "Removed person"
- [x] Given a job with no tech id, when Olivia reads the jobs table and the job drawer, then Tech still shows "No technician assigned"
- [x] Given Dani's done job, when Olivia opens its Money card, then it reads "Removed person gets" and "Closed {time} by Removed person · {method}"
- [x] Given Dani's job in a customer drawer, when Olivia opens it, then the row names "Removed person"
- [x] Given Dani's job on today's board, when Olivia reads Team jobs today, then Tech shows "Removed person"; a job with no tech id still shows "No tech yet"

## Permissions

- No change: no route, access or data change (the API sheet changes one word). Each screen
  keeps its own action check (`balance.view_all`, `analytics.view_all`, `job.view_all`); business A's rows never show on B

## Money edge cases

- No amount changes: cents, signs and totals of Dani's rows read the same as before

## Out of scope

- Timeline `byName`, given-back `techName`, open offers: no id beside the name (contract change)
- `jobPercentPreview.techName` and calendar techs: null means "no tech yet" there
- Correction hint words that address the tech; cancel words (a removed person holds no open job)
