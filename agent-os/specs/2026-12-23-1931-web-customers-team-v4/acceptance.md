# Acceptance: web Customers and Team in the v4 look (B348, part 1)

Each line becomes one test with the same words. Words, columns and sources: `shape.md`.

## Customers

- [x] Given the page, then the title is "Customers" and the line under it "Everyone you have worked for."
- [x] Given Maria Gonzalez-Whitfield (412 7th Ave, last job Dec 11 Lockout, 6 jobs, 124000 cents), then her row reads the name over the address, "Dec 11" over "Lockout", "6" and "$1,240.00"
- [x] Given a last job that starts today in the business time zone, then the row reads "Today" over the job type, also when it is another day in the browser or in UTC
- [x] Given a customer with no name, then the phone stands in the name's place; with no address, then there is one line; with no last job, then Last job reads "—"
- [x] Given a long name or address, then it stays on one line cut with "…" and the whole text is in its title
- [x] Given the search box, then it reads "Search name, phone or address", and asks as before: `q` from 2 characters, 250 ms after the last key, in the POST body and never in the URL
- [x] Given 25 customers of 40, then the footer reads "25 of 40 customers" with Show more customers; when pressed, then it asks once with `nextCursor`, the rows join under the held ones, and it reads "40 of 40 customers" with no button
- [x] Given a customer is open, when more customers load, then the panel stays open
- [x] Given more customers fail to load, then the held rows stay under "Couldn't refresh", and Try again asks for the same page; given 403 or 404, then no held customer shows
- [x] Given more were loaded, when the search text changes, then page one is asked with no cursor and the panel closes
- [x] Given a customer is on two loaded pages, then they show once
- [x] Given a click on a row, or Enter on its open button, then the customer's panel opens and the row is marked; when it closes, then the focus is back on that row's open button
- [x] Given 899 px, then each customer is a card with name, address, spent, "Dec 11 · Lockout · 6 jobs", and opens the same panel
- [x] Given no customer, no match, no access, loading, error, offline or a customer from the URL that is gone, then the page shows the words it showed before

## Team

- [x] Given the page, then the title is "Team", the line under it "Who works with you and what they earn.", and Invite a tech opens the form
- [x] Given the members, then the columns are Name, Share, Status and Owes you, in the API's order, and invites stay in their own table above
- [x] Given a tech, then the row reads the name over "(347) 555-0101"; with no name the phone once; given someone who manages, then "Owner · (347) 555-0101" is under the name, or "Owner" with no phone
- [x] Given a tech at 40%, then Share reads "40%"; a 35% default "35% · default"; someone who manages "—"
- [x] Given a turned off tech, then Status reads "Disabled"; else "Active"
- [x] Given 3 techs and an owner, then the footer reads "3 techs"
- [x] Given no tech and no invite, then the line about the first tech shows with the owner's row
- [x] Given a tech's row, when it is clicked or Enter is pressed on its open button, then the panel opens and the row is marked; when it closes, then the focus is back there
- [x] Given a row of someone who manages, then it has no open button and a click opens nothing
- [x] Given 899 px, then each member is a card with name, phone, share, status and balance, and only a tech's opens

## Owes you

- [x] Given balances of -41245, 5000 and 0, then the cells read "$412.45", "$50.00" over "You owe", and "$0.00"
- [x] Given a tech `listBalances` leaves out, then the cell reads "$0.00"; someone who manages and is left out "—"
- [x] Given balances are loading, then the team shows and no cell has an amount
- [x] Given balances fail to load, then the team still shows, the cells read "—", the footer says "Balances couldn't load", and Try again asks only for them
- [x] Given balances were read and a new read fails, then no old amount stays
- [x] Given a tech was settled or a job corrected from the panel, when the balance is read again, then the row and the panel show the same amount

## Team search

- [x] Given "dan" is typed, then only people whose name has it show, any case, and nothing new is asked
- [x] Given "555-0142" or "5550142", then the person with that phone shows; given part of an email, then the waiting invite with it shows
- [x] Given a search that matches one of 3 techs, then the footer reads "1 of 3 techs"
- [x] Given a list with no match, then it is not drawn; given no match in any, then "No one matches “xyz”" shows
- [x] Given a tech is open, when the search drops their row, then the panel stays open
- [x] Given a search text, then it is not in the URL, and it is empty after the business changes

## Past members and the confirms

- [x] Given past members, then their table has the title and line of today, Person, Left, What stays, and Erase data named "Erase Jordan's data"; an erased one has no button
- [x] Given 899 px, then each past member is a card with the same facts and button
- [x] Given Turn off or an erase (from the panel or Past members), then the confirm is an `alertdialog` over the page and any open panel, with the safe button first, and Escape closes only the confirm
- [x] Given a confirm closes with the safe button, Escape or after it worked, then the focus goes back to the button that opened it, or to the panel when that button is gone, or to the page's title with no panel open
- [x] Given a confirm's own lines (open jobs, errors, sent once, 403 and 404), then their tests pass as before

## Permissions

- [x] Given no `balance.view_all` in this business, then there is no Owes you column and `listBalances` is not asked
- [x] Given `balance.view_all` only in business B, when Team shows A, then nothing is asked for A's balances
- [x] Given the page changes from business A to B, then no customer, tech, search text, cursor or amount of A shows or is asked for B
- [x] Given any team read or action answers 403 or 404, then no name, phone or amount stays on screen; a 403 or 404 of `listBalances` alone only hides the amounts

## Shared parts

- [x] Given `rowOpen.canOpen` answers false for a row, then it has no open button and a click does not open it, in the table and the cards; without `canOpen` every row opens
- [x] Given the files of Customers and Team, then none imports `Table`, `PagingFooter`, `SearchBox`, `Pill`, `Button`, `Dialog`, `OverPanel`, `EmptyState` or `tableCard` from `features/ui`
- [x] Given 390, 900, 1200 and 1440 px (real browser), with and without a panel, then every column, button and search box can be reached and nothing is cut off

## Out of scope

- Part 2: the Settings header, the shared error, loading and banner states, the share choices, the failed log out card
- Edit a customer on the web (no approved picture), a business switch in the sidebar
- Any change to the panels' content or to the invite form
