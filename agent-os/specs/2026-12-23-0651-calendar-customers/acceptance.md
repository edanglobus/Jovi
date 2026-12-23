# Acceptance: calendar, phone Jobs and Customers, one word per status

## Status words (B481)

- [ ] Given a job in each status, when it shows on any web or phone screen, then it has the one word from `shape.md`
- [ ] Given an offered job, when it shows, then the word is Needs a tech and the number of techs asked is a note beside it
- [ ] Given both apps' texts, when a test reads them, then the status words are equal and come from one shared list
- [ ] Given an export or an email to the business, when it names a job's status, then it uses the same words
- [ ] Given a late job, when it shows, then its status word stays and the minutes late are a note

## API (B502, B503)

- [ ] Given a caller with `customer.view`, when they read the calendar, then each job has the customer's name; without it the name is null
- [ ] Given a late job, when the calendar is read, then `lateSince` matches the board and `techPhone` is null without `team.manage`
- [ ] Given a canceled job, when the calendar is read without `includeCanceled`, then it is left out; with it, it is there
- [ ] Given a customer with done jobs, when they are read, then `spentCents`, `lastJob` and `createdAt` match the customers list
- [ ] Given an owner, when they edit a name, phone, email or address, then it is saved and the audit log names the fields without the values
- [ ] Given a phone another customer of the business has, when it is saved, then the answer is 409 and nothing changes
- [ ] Given a tech, or an owner of another business, when they edit a customer, then they are refused

## Web calendar (B504)

- [ ] Given today, when Day opens, then Needs a tech is the first column and each tech has one with free or busy until
- [ ] Given another day, when Day opens, then the heads show only the number of jobs
- [ ] Given a late job, when Day shows, then its block says how late and has Call; with no phone there is no button
- [ ] Given a job with no tech, when Assign is pressed, then who is free shows and picking one assigns it
- [ ] Given a job of an hour or less, when Day shows, then its status is on the first line and nothing is cut off
- [ ] Given Week, when it shows, then each tech is a row and each job sits under its day in the business time zone
- [ ] Given a click on a job, when it opens, then it is in the side panel and the calendar stays
- [ ] Given a week with no jobs, a slow answer or an error, when it shows, then the page says so and offers the next step

## Phone Jobs (B505)

- [ ] Given jobs that need the owner, when Jobs opens, then they are on top with their one button, then the rest of today
- [ ] Given the In progress chip, when pressed, then only On the way and Arrived jobs show
- [ ] Given a name, phone or address, when searched, then matching jobs of every day show
- [ ] Given saved filters, when the Filters chip is pressed, then the filter sheet and the saved sets work as before
- [ ] Given B373 is not built, when Jobs shows, then there is no Unpaid chip and no Mark paid

## Phone calendar (B506)

- [ ] Given Jobs, when the calendar button is pressed, then today opens with a count under each day of the week
- [ ] Given a tech is picked, when the day shows, then only their jobs show; Everyone brings all back
- [ ] Given today, when the list shows, then the now line sits between past and coming jobs; other days have none
- [ ] Given a job with no tech, when Assign is pressed, then the "Who should take it?" sheet opens

## Phone customers (B507)

- [ ] Given Me, when Customers is pressed, then the list opens with who was served lately first; a caller without `customer.view` has no such row
- [ ] Given a customer, when Call, Text or Map is pressed, then the phone's own app opens; with no address there is no Map
- [ ] Given New job for a customer, when pressed, then the form has their name, phone and last address
- [ ] Given a customer with more jobs than one page, when the list is scrolled, then the rest load
- [ ] Given Edit, when a change is saved, then the page shows it; a taken phone says so beside the field
