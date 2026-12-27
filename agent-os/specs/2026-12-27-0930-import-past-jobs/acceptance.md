# Acceptance: Import past jobs from Excel or CSV

Each line becomes one test with the same words. All names, phones and addresses in tests are made up.

## Reading a file

- [ ] Given an .xlsx file, when it is read, then every sheet comes with its rows, and dates, numbers, formula results and rich text come as values
- [ ] Given a CSV with commas, semicolons or tabs, quotes, line breaks in quotes and a BOM, then the cells are right
- [ ] Given a file with a password, an .xls, a broken file, an empty one, over 5,000 rows, or one that unzips to over 20 MB, then it is refused with that reason

## Columns

- [ ] Given our template, when it is read, then every column is matched and nothing needs a fix
- [ ] Given date, client, phone, price, closing price, parts, technician payment, net income and total, then each goes to its place, price is the quoted one and total is not imported
- [ ] Given only a price column, then it is the price charged
- [ ] Given a title above the headers, then the headers are still found
- [ ] Given a column matched to a price whose values are addresses, then it is an error and there is no check
- [ ] Given a header that says phone over values that are not phones, then it is not matched by itself
- [ ] Given two columns matched to the same thing, or no column for a needed thing, then the problem says so
- [ ] Given dates that can all be read two ways, then the question comes with both readings, and no check until answered
- [ ] Given a date with a day after the 12th, then nothing is asked
- [ ] Given sheets with the same columns, then all are read; one with other columns is left out until picked

## Rows

- [ ] Given total rows, repeated header rows and empty rows, then none becomes a job
- [ ] Given a row with no date, a word for a date, today or a later day, no price, a word for a price, no customer or a bad phone, then it stays out with that reason and its row number
- [ ] Given charged 240, parts 40, tech 70 and kept 130, then it adds up; kept 150 stays out as "doesn't add up"
- [ ] Given kept equals charged less tech's pay, then the parts are the tech's
- [ ] Given no tech's pay but a kept, then the tech's pay is worked out; given neither, then kept is unknown
- [ ] Given the same day, customer and price twice, then the second is the same as the first's row; given it is saved already, then it says so
- [ ] Given a canceled row, then it stays out

## Names and check

- [ ] Given tech names and job types of the file, then each is matched to the business's own when the words agree, else kept as a name or added
- [ ] Given a file with no problem, then the check has jobs, charged, kept, customers, jobs by month and the first jobs

## Saving

- [ ] Given a checked file, when it is imported, then each job is done on its own day, with the file's amounts, and the tech's name
- [ ] Given it, then no ledger line, job event, outbox event, queue item or notification is written
- [ ] Given a known phone, then that customer's name and address stay as they were; a new phone adds a customer
- [ ] Given a row with a name and no phone, then no customer shows in Customers and the job still shows the name
- [ ] Given the same import id twice, then the jobs are saved once
- [ ] Given another import came in since the check, then 409 `import_changed` and nothing is saved
- [ ] Given a wrong column or an open question, then 409 `import_not_ready` and nothing is saved
- [ ] Given 5,000 rows, then they are saved in one call within its time limit

## After it

- [ ] Given jobs from last year, then History has every month from the oldest one, with revenue, jobs and profit
- [ ] Given a month with a job whose kept is unknown, then its profit is null; the month next to it keeps its own
- [ ] Given imported jobs, then the job list shows the name and the tech of the file, and the word search finds them
- [ ] Given an imported job, then its detail says which file and row it came from, and its money
- [ ] Given one, when it is corrected, invoiced, estimated or its receipt is sent, then it is refused
- [ ] Given imported jobs, then insights answers, busy hours leave them out, and unknown kept is counted
- [ ] Given imports only, then Get started still asks for the first job
- [ ] Given the nightly check of monthly sums, then it finds no difference

## Undo

- [ ] Given an import, when it is undone, then its jobs and untouched new customers are gone, and History is as before
- [ ] Given a customer it added who got a new job or was edited, then they stay
- [ ] Given another import and jobs made by hand, then they stay
- [ ] Given it was undone already, then the answer is the same and nothing changes

## Permissions

- [ ] Given a tech, when they check, import, list or undo, then 403
- [ ] Given another business's id, then 403 or 404, and nothing is read or changed
- [ ] Given a tech, then they see no imported job
- [ ] Given a caller of `/v1/jobs`, when the body is over 256 KB, then still 413

## Web

- [ ] Given Jobs or History, then Import opens the page for someone with `import.run`, and nobody else
- [ ] Given a file is dropped, then its columns show, and Next is off while one is wrong
- [ ] Given a file that can't be opened, then the page says why and what to do, and nothing is lost
- [ ] Given the check, then the button says how many jobs go in, and the rows that stay out can be seen and downloaded
- [ ] Given a cell that starts with =, +, - or @, then the download can't run it as a formula, and it can be imported again
- [ ] Given an import is done, then History, Jobs and Customers are read again, and Undo asks first
- [ ] Given a month whose profit is unknown, then History says "Not known"
- [ ] Given an imported job is opened, then it shows where it came from and its amounts, and no buttons that change it
- [ ] Given setup, then the last step offers the import, and it can be skipped
- [ ] Given Copy the text, then the clipboard has the instructions with every column of the template

## Phone

- [ ] Given an imported job, when its page opens, then it shows the file's money and no buttons that change it
