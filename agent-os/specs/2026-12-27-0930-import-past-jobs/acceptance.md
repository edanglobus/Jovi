# Acceptance: Import past jobs from Excel or CSV

Each line becomes one test with the same words. All names, phones and addresses in tests are made up.

## Reading a file

- [x] Given an .xlsx file, when it is read, then every sheet comes with its rows, and dates, numbers, formula results and rich text come as values
- [x] Given a CSV with commas, semicolons or tabs, quotes, line breaks in quotes and a BOM, then the cells are right
- [x] Given a file with a password, an .xls, a broken file, an empty one, over 5,000 rows, or one that unzips to over 12 MB, then it is refused with that reason; a harmful one never hangs the API

## Columns

- [x] Given our template, when it is read, then every column is matched and nothing needs a fix
- [x] Given date, client, phone, price, closing price, parts, technician payment, net income and total, then each goes to its place, price is the quoted one and total is not imported
- [x] Given only a price column, then it is the price charged
- [x] Given a title above the headers, then the headers are still found
- [x] Given a column matched to a price whose values are addresses, then it is an error and there is no check
- [x] Given a header that says phone over values that are not phones, then it is not matched by itself
- [x] Given two columns matched to the same thing, or no column for a needed thing, then the problem says so
- [x] Given dates that can all be read two ways, then the question comes with both readings, and no check until answered
- [x] Given a date with a day after the 12th, then nothing is asked
- [x] Given dates written both ways ("13/02", "02/15"), or an Excel that turned some around and left the rest as text, then it asks, and the answer wins
- [x] Given a percent column ("Commission %"), then it is never read as dollars
- [x] Given over 60 job types or 100 techs in a column, then that column is an error
- [x] Given sheets with the same columns, then all are read; one with other columns is left out until picked

- [x] Given a column we don't know, then its text goes to the job's note with the column's name
- [x] Given a sheet hidden in Excel, then it is shown and stays out until it is picked

## Rows

- [x] Given total rows, repeated header rows and empty rows, then none becomes a job
- [x] Given a row with no date, a word for a date, today or a later day, no price, a word for a price, nothing about it or a bad phone, then it stays out with that reason and its row number
- [x] Given charged 240, parts 40, tech 70 and kept 130, then it adds up; kept 150 stays out as "doesn't add up"
- [x] Given kept equals charged less tech's pay, then the parts are the tech's
- [x] Given no tech's pay but a kept, then the tech's pay is worked out; given neither, then kept is unknown
- [x] Given the same day, customer and price twice, then the second is the same as the first's row; given it is saved already, then it says so
- [x] Given a canceled row, also "Cancelled by client", then it stays out
- [x] Given "Total" or "Monthly total" beside a date, then it is a total; "Total Car Care" is a customer
- [x] Given parts and tech's pay above the price and no kept, then the row stays out
- [x] Given one price over merged rows, then only the first row has it
- [x] Given no parts in the row, then the parts are "Not known"; "$0" is $0
- [x] Given rows with no date under one that has, then they stay out, or have the date above when the person says so
- [x] Given "100,50" or "$1,250.00", then they are prices; given "1.250,50" or "1.250", then the row stays out
- [x] Given any file, then jobs and rows that stay out add up to its rows
- [x] Given a job saved already on that day with another price, then the check shows both prices

## Names and check

- [x] Given tech names and job types of the file, then each is matched to the business's own when the words agree, else kept as a name or added
- [x] Given a file with no problem, then the check has jobs, charged, kept, customers, jobs by month and the first jobs

## Saving

- [x] Given a checked file, when it is imported, then each job is done on its own day, with the file's amounts, and the tech's name
- [x] Given it, then no ledger line, job event, outbox event, queue item or notification is written
- [x] Given a known phone, then that customer's name and address stay as they were; a new phone adds a customer
- [x] Given a row with a name and no phone, then no customer shows in Customers and the job still shows the name
- [x] Given the same import id twice, then the jobs are saved once
- [x] Given another import came in since the check, then 409 `import_changed` and nothing is saved
- [x] Given a wrong column or an open question, then 409 `import_not_ready` and nothing is saved
- [x] Given 5,000 rows, then they are saved in one call within its time limit

## After it

- [x] Given jobs from last year, then History has every month from the oldest one, with revenue, jobs and profit
- [x] Given a month with a job whose kept is unknown, then its profit is null; the month next to it keeps its own
- [x] Given imported jobs, then the job list shows the name and the tech of the file, and the word search finds them
- [x] Given an imported job, then its detail says which file and row it came from, and its money
- [x] Given one, when it is corrected, invoiced, estimated or its receipt is sent, then it is refused
- [x] Given imported jobs, then insights answers, busy hours leave them out, and unknown kept is counted
- [x] Given imports only, then Get started still asks for the first job
- [x] Given imported jobs, then a type, an area and customers who come back count the unknown ones, and how they paid leaves them out
- [x] Given a tech, then History has no month from before they joined
- [x] Given imported jobs, then balances, jobs to settle, the calendar and techs' own numbers are as before
- [x] Given an export, then an imported job has its day, no time of day, and the tech's name
- [x] Given the nightly check of monthly sums, then it finds no difference

## Undo

- [x] Given an import, when it is undone, then its jobs and untouched new customers are gone, and History is as before
- [x] Given a customer it added who gets a job while Undo runs, then they stay
- [x] Given two files with the same new customer, when both are undone in any order, then the customer is gone
- [x] Given an erased member, then their name goes from imported jobs
- [x] Given a customer it added who got a new job or was edited, then they stay
- [x] Given another import and jobs made by hand, then they stay
- [x] Given it was undone already, then the answer is the same and nothing changes

## Permissions

- [x] Given a tech, when they check, import, list or undo, then 403
- [x] Given another business's id, then 403 or 404, and nothing is read or changed
- [x] Given a tech, then they see no imported job
- [x] Given a caller of `/v1/jobs`, when the body is over 256 KB, then still 413

## Web

- [x] Given Jobs or History, then Import opens the page for someone with `import.run`, and nobody else
- [x] Given a file is dropped, then its columns show, and Next is off while one is wrong
- [x] Given a file that can't be opened, then the page says why and what to do, and nothing is lost
- [x] Given the check, then the button says how many jobs go in, and the rows that stay out can be seen and downloaded
- [x] Given a cell that starts with =, +, - or @, then the download can't run it as a formula, and it can be imported again
- [x] Given an import is done, then History, Jobs and Customers are read again, and Undo asks first
- [x] Given a month whose profit is unknown, then History says "Not known"
- [x] Given an imported job is opened, then it shows where it came from and its amounts, and no buttons that change it
- [x] Given setup, then the last step offers the import, and it can be skipped
- [x] Given Copy the text, then the clipboard has the instructions with every column of the template

## Phone

- [x] Given an imported job, when its page opens, then it shows the file's money and no buttons that change it
