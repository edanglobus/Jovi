# Acceptance: customer and tech in the web side panel (B469)

Each line becomes one test with the same words. Sarah Miller is a customer, Dani Reyes a tech.

## Customer

- [ ] Given a customer row, when it is pressed, then the shared panel shows "Customer", the name, the phone, and Call, Text and Map with the right links
- [ ] Given a customer with no address, then there is no Map and no Address
- [ ] Given `searchJobs` totals of 4 jobs and 68000 cents, then it reads Spent with you $680.00 and Jobs 4, from the page business's totals
- [ ] Given their newest job starts today in the business time zone, then Last job reads "Today"; another day reads "Dec 19"; no job, then Last job is not shown
- [ ] Given a done job and an open one, then each row has type, number, date, tech and status, and only the done one has an amount
- [ ] Given more jobs than one page, when Show more jobs is pressed, then the next page is added; if it fails, the rows stay with Try again
- [ ] Given the jobs fail to load, then the head, Details and New job stay, and Try again loads them
- [ ] Given a page 1200 px or wider, when another row is pressed, then the panel shows that customer and the list was never dimmed

## New job for this customer

- [ ] Given "New job for Sarah" is pressed, then New job opens with her phone, name and address, and nothing of hers is in the URL
- [ ] Given a customer with no name, then the button reads "New job for this customer"
- [ ] Given no `job.create` in this business, then there is no such button
- [ ] Given New job is closed with Escape, then the customer's panel is still open
- [ ] Given a job was made there, then the customer's jobs and the customers list are read again

## Tech

- [ ] Given a tech row, when it is pressed, then the panel shows "Technician · active", the name, the phone, Call and Text; no phone, then no links
- [ ] Given a balance of -41245, then it reads $412.45 and "Dani owes you"; given 5000, then $50.00 and "You owe Dani"
- [ ] Given a zero balance, or a tech `listBalances` leaves out, then it reads $0.00 and "Nothing to settle" with no Settle up
- [ ] Given a balance, when Settle up is pressed, then Money opens on Dani's confirm step and nothing was sent
- [ ] Given the balance fails to load, then it says so with Try again, shows no amount and no Settle up
- [ ] Given Dani has two jobs today, then Today reads "2 jobs", with the done amount on the done one and the quote on the open one
- [ ] Given a business in Chicago and a browser in Tokyo, then Today asks from Chicago's midnight to the next
- [ ] Given no jobs today, then there is no Today
- [ ] Given today's jobs fail to load, then Today says so with Try again

## Tech share and access

- [ ] Given no change to the share, then Save share and Cancel are not shown
- [ ] Given the share was changed, then "Share not saved yet", Cancel and Save share show; Cancel brings the saved share back and sends nothing
- [ ] Given Save share is pressed twice, then it is sent once, the panel stays open with the new share and "Share saved", and the footer goes
- [ ] Given a save fails, then the reason shows and the picked share stays
- [ ] Given a turned off tech, then the share can't be changed and Turn back on shows
- [ ] Given Turn off, when it is pressed, then the confirm opens over the panel, and Escape closes only the confirm
- [ ] Given a turned off tech and `team.erase`, then Erase personal data and its confirm work as before

## A job in the same panel

- [ ] Given a job in Sarah's list, when it is pressed, then it opens in the same panel with Back "Sarah Miller", and only one panel is on screen
- [ ] Given a job in Dani's Today, when it is pressed, then it opens in the same panel with Back "Dani Reyes"
- [ ] Given that job, then it has the same parts and buttons as on Jobs, for each status
- [ ] Given that job, when Back is pressed, then the customer is there with every page of jobs already shown
- [ ] Given a share that was changed but not saved, when a job is opened and Back is pressed, then the change is still there
- [ ] Given Close the job or Correct the amount is open, when Back is pressed, then the job shows, and Back again shows the person
- [ ] Given an arrived job is closed there, then the panel shows Done with its saved money, not the old row
- [ ] Given a job was changed there, when Back is pressed, then the jobs, spent and balance are read again
- [ ] Given a job from a customer, then its Details have no "Open Sarah Miller"; from a tech they do
- [ ] Given that job, when X or Escape is pressed, then the whole panel closes, `customer` leaves the URL, and the focus goes back to the row
- [ ] Given that job, when another row is pressed, then that customer or tech shows, not the job
- [ ] Given an assign that fails after the panel was closed, then the page names the job and why
- [ ] Given the Jobs page, then its panel works as before (its tests don't change)

## Permissions

- [ ] Given no `balance.view_all` in this business, then the balance is not shown and `listBalances` is not asked
- [ ] Given `balance.view_all` but no `settlement.manage`, or Money showing another business, then the balance shows with no Settle up
- [ ] Given no `job.view_all` in this business, then Today is not shown and not asked
- [ ] Given the page changes from business A to B with a person or a job open, then the panel closes and nothing of A is on screen
- [ ] Given the open job answers 404, then the customer's name, phone and address leave its title and Details; Back still works
- [ ] Given a member action answers 403 or 404, then the panel closes and no names or phones stay on screen

## Out of scope

- What the API does not send: "3 jobs since Dec 18" under the balance, "2 locks" in a job's row
- Customer since, and spent and last job on `getCustomer` (B502); editing a customer (B503)
- The Customers and Team tables in v4 (B348), Invite a tech (B479)
- Moving Settle up, Edit job, Resend and the old dialogs to the shared panel (B470)
