# Acceptance: phone customers in the new look (B507)

Each line becomes one test with the same words. (P) = from `../2026-12-23-0651-calendar-customers/acceptance.md`.
Screens don't load in node: rules are tested in plain `.ts`, wiring by reading the files, as in `search/jobs-screen.test.ts`.

## The way in

- [ ] Given `customer.view` in any business, when Me shows, then it has a Customers row that opens the list; without it there is no row (P)
- [ ] Given Jobs, then it has no Customers button any more

## The list

- [ ] Given 214 customers, then the line under the title reads "214 people and businesses"; given 1, "1 customer"
- [ ] Given a last job today, yesterday, on Dec 14 and on Dec 14 of last year, then the lines read "Lockout, today", "Lockout, yesterday", "Lockout, Dec 14" and "Lockout, Dec 14, 2025", in the business time zone
- [ ] Given the business time zone is not read yet, then the line is only the job type; given no last job, then there is no line
- [ ] Given a customer with no name, then the title is the phone; the end reads "4 jobs" or "1 job"
- [ ] Given a search, then it is asked 250 ms after the last key, with `q` only from 2 characters, in the body and never in a route
- [ ] Given a next page, when the end of the list is reached, then it is asked once with the cursor; a customer on both pages shows once
- [ ] Given a person who sees customers in two businesses, then the list is asked with no `businessId` and shows both, each row's day in its own business's time zone, and a row opens the customer in its own business
- [ ] Given many customers, then each is its own item of the list, in one card with one title

## The customer

- [ ] Given a customer saved in March this year, then the line reads "Customer since March"; last year, "Customer since March 2025"
- [ ] Given a customer, when Call, Text or Map is pressed, then the phone's own app opens; with no address there is no Map (P)
- [ ] Given the phone can't open it, then a line says so
- [ ] Given New job for a customer, when pressed, then the form has their name, phone and last address, in the customer's business (P)
- [ ] Given a customer, then Spent, Jobs and Last job come from `getCustomer`; with no job, Last job reads "None yet"
- [ ] Given an email or an address, then it has its row; without one there is no row
- [ ] Given a customer with more jobs than one page, when the list is scrolled, then the rest load (P), and a job on both pages shows once
- [ ] Given a done, open and canceled job, then the rows read "Lockout · #1042" over "Today, Dani, Done" with "$185" at the end of the done one and nothing at the end of the others
- [ ] Given a job with no tech, then the line reads "Dec 14, Needs a tech"; given an erased tech, then it names "Removed person"
- [ ] Given the jobs fail to load, then the customer still shows and the Jobs card has Try again, which asks only for the jobs

## Edit

- [ ] Given one changed field, when Save is pressed, then only that field and the business are sent; given none, then nothing is sent and the sheet closes
- [ ] Given the phone typed another way or the email in capitals, then it counts as not changed
- [ ] Given an emptied name, email or address, then `null` is sent; given an emptied or wrong phone or a wrong email, then nothing is sent and the problem is beside its field
- [ ] Given Edit, when a change is saved, then the page shows it (P), and the list and the other screens read again
- [ ] Given `customer_phone_taken`, then "Another customer has this phone" shows beside Phone, the sheet stays with what was typed, and changing the phone clears it (P)
- [ ] Given no connection or another failure, then a line says so, what was typed stays, and Save sends again
- [ ] Given a save with no clear answer, when the old value is put back and Save is pressed, then it is sent, as the first may have been saved
- [ ] Given a save the API surely refused, when the old value is put back and Save is pressed, then nothing more is sent and the sheet closes
- [ ] Given the sheet is closed or signed out before the answer of a save, then the customer is not put back into memory
- [ ] Given Save is pressed twice, then one edit is sent
- [ ] Given the sheet is open, when the customer is read again behind it, then what was typed stays
- [ ] Given the edit route, then it has only the two ids, and no name, phone or email is put in a route, storage or a log

## States

- [ ] Given no customer at all, then the page reads "None yet" with no search, and the card has "Your first customer shows here", New job and outline rows; without `job.create` there is no New job
- [ ] Given a search with no match, then "No customers match" shows and the search stays
- [ ] Given a failed reload of the list or the customer, then the last answer stays with a line
- [ ] Given the list or the customer is read again and refused (403, 404 or `no_business`), then nothing that was read stays, also when the next read gets no answer
- [ ] Given a later page of customers or jobs is refused, then the pages before it go too
- [ ] Given the screen or the app comes back to the front, then it is read again; answers leave memory with the screen

## Permissions

- [ ] Given no `customer.view` anywhere, when the list's address is opened, then nothing is asked and it says "You can't see customers here."; the same for a customer of a business without it
- [ ] Given `customer.edit` in business A only, then a customer of A has Edit and one of B has none, and B's edit address asks nothing
- [ ] Given `job.create` in business A only, then a customer of B has no New job
- [ ] Given an edit is refused (403 or 404), then the sheet says so with no name, phone or email, and the page behind is read again

## Shared parts

- [ ] Given `directionsUrl` in `@jovi/shared`, then a tech's job opens the same address as before on both phones
- [ ] Given the app's bundle, then it stays under `bundle-limit.json` with no new library

## Old tests that change

Only these; every other test must pass unchanged.

- `customers/customers.test.ts`: `customerRow` (phone and spent leave the row), `cardTotals` (goes), `cardJobRow` and
  "cardJobRow job number" (title and line words), `customersEmptyText` (goes: the empty card has its own words)
- `customers/removed-person.test.ts`: the line's form; it still names "Removed person"
- `calendar/calendar-screen.test.ts` (B506, merged meanwhile): the calendar button is no longer "beside Customers"
- `tech-job/work.test.ts`: `directionsUrl` is imported from `@jovi/shared`

## Out of scope

See `shape.md`: "Lately" order, the quote of an open job and job notes in the history (all B580), Paid, erase, opening a job from here, a business name on the list.
