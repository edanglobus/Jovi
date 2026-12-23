# Acceptance: phone shell v4 (B351)

Each line becomes one test with the same words, unless marked (run): then the build phase runs it and puts the
result in the PR. "Dani" is a tech, "Avi" an owner.

## Color

- [x] Given the semantic colors, then `bg/brand-selected` is #EFF4FF and `text/link` on it meets WCAG AA

## Tab bar (`TabBar`)

- [x] Given four items, then each shows its icon and label, and the icon is hidden from screen readers
- [x] Given the active tab, then it is the only one announced as selected, in `text/link` on a `bg/brand-selected` pill
- [x] Given another tab is pressed, then `onSelect` runs once with its id
- [x] Given an `action`, then a round white button 64 wide with an ink border stands after the bar, is read by its
      label, is not one of the tabs, and a press runs it once
- [x] Given no `action`, then no button is drawn and the bar takes the whole row
- [x] Given the bar, then it is 64 high, white, fully round, 8 from the sides, and each tab is at least 44 by 44
- [x] Given a bottom inset of 34, then the bar ends 34 above the screen's end; given 0, then 12
- [x] Given a bottom inset, then `tabBarRoom` is the distance from the screen's end to the bar's top
- [x] Given a press on the page beside the bar, then the page gets it
- [x] Given motion is on, when the active tab changes, then the pill ends on the new tab; given right-to-left, too
- [x] Given reduced motion, when the active tab changes, then the pill is on the new tab at once

## Tab page (`TabPage`)

- [x] Given a title, then it is a heading, 34 high text at weight 700, on `bg/page`, below the top inset
- [x] Given a subtitle, then it is under the title in `text/tertiary`; given none, then no empty line is drawn
- [x] Given `start` and `end`, then they are on the title's row, before and after it

## Tabs in the app

- [x] Given an owner or a tech, when the tabs show, then they are Today, Jobs, Money and Me, each with its icon (one
      list, no role input)
- [x] Given another tab, when it is pressed, then `tabPress` is sent and the tab opens
- [x] Given the open tab, when it is pressed, then `tabPress` is sent and nothing opens
- [x] Given a screen stops `tabPress`, then the tab does not open
- [x] Given each tab's route, then its name and path are the same as before

## New job button

- [x] Given Avi may create jobs in one business, then every tab has the "+" named "New job"
- [x] Given Avi presses it, then `/new-job` opens through `navigate`, so a second quick tap opens no second sheet
- [x] Given Today, then the old wide New job button is gone

## Content and the bar

- [x] Given the board, the calendar, the jobs list and the balances, then the end of each has the bar's room under it
- [x] Given the jobs list is loading, empty, failed or offline, then its card scrolls with the bar's room under it
- [x] Given the Me tab, then it scrolls, and Log out is above the bar at the end
- [x] Given a tech with only offers on Today, then the page scrolls
- [x] Given Today, Jobs, Money or Me, when the phone is offline, then the offline bar shows under the title with the
      count of waiting updates, as before
- [x] Given Today, then the logo is before the title and the businesses left out notice is above the offline bar
- [x] Given New job was sent from Money, then "Job sent" with Undo shows above the bar on Money
- [x] Given a job was handed back, then "Job given back" shows above the bar

## Sheet and links

- [x] Given `sheetOptions()`, then it is a `formSheet` with a grabber at full height; given heights, then it uses them
- [x] Given the root layout, then `new-job` uses `sheetOptions`, and `delete-account` and `team/invite` are still `modal`
- [x] Given New job opened from a calendar slot or a customer card, then the route still passes the same values
- [x] Given New job is a sheet on Android, then its form scrolls inside the sheet
- [x] Given a push tap on an offer or a job, or an invite link, then the same route opens as before
- [x] Given the tabs layout, then saved moves are still sent and the push token still saved while the tabs are open

## Permissions

- [x] Given Dani without `job.create`, then no tab has the "+"
- [x] Given Dani may create jobs only in business B, then the "+" shows, and New job opens for B, never A
- [x] Given the token is refreshed and `job.create` is gone, then the "+" goes without a new log in
- [x] Given nobody is signed in, then there is no "+"

## Checks

- [x] (run) Given the iOS and Android export, then the JS is at most 10% over the size before B349
- [x] (run) Given the stories next to the drawings, then bar, pill, "+" and title match, and only new story pictures are added
- [x] (run) Given the tab routes in a throwaway Storybook, as an owner and as a tech, then nothing hides behind the bar

## Out of scope

- What the screens show (B352, B354, B377 to B381), a tech adding a job (B436)
- New job's drawn sheet height and header (B379); moving other modals and sheets
- Pushed pages' headers, the bar shrinking on scroll, a bell on Today, the system font (B365), dark mode, iPad
