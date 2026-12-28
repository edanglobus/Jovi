# Acceptance: the wide QA round

## Phone

- [x] Given an owner closes their own job, then nobody is asked who has the money or who paid for a part
- [x] Given an owner with nothing open, then they are not in their own list to settle with
- [x] Given Review on a tech's question, then the job's page shows what the tech asked
- [x] Given an owner's open job, then its page shows the note, the answers and Urgent
- [x] Given an owner who also works for another business, then Jobs and History open the one they run
- [x] Given a person who may change the tech, then the job has no "Give job back"
- [x] Given nobody else can take a job, then Change tech says so
- [x] Given a tech with no jobs, then the empty page has no words on sending jobs to techs
- [x] Given a first business, then the join sheet doesn't speak of other businesses
- [x] Given a canceled job in History, then its row says Canceled, and the year doesn't say "so far" when it is over
- [x] Given a question on a line, then the amount says who gives whom, also once settled
- [x] Given a found customer, then the phone number is written as people write it, and four digits still find one
- [x] Given a long name in Settle-ups, then both names can be read
- [x] Given the settle button, then it has one name in Money, help and offline words

## Web

- [x] Given a job of a customer with no name, then Jobs to settle doesn't call the customer removed
- [x] Given a job late for more than a day, then Today says days, as the Jobs table
- [x] Given an open job not sent to anyone, then Edit doesn't say that techs get the changes
- [x] Given a job for now that was just made, then Today doesn't offer to do it now again
- [x] Given an amount of six figures, then the numbers over a table are not cut
- [x] Given Appearance on a phone, then it says "device", not "computer"
- [x] Given Customers, then the ones served last come first

## Excel (B887)

- [x] Given an export of the job list, then the file says the business's name, not its id; the audit row keeps the id

## Second look

- [x] Given an item of an estimate or invoice with no quantity, when it is saved, then it is one of them (B888)
- [x] Given an owner closes their own job on the web, then nobody is asked who has the money or who paid for a part, as on the phone (B889)
- [x] Given a canceled job, then it is never a customer's last job: the list shows and orders by the newest one that was not canceled, and a customer with only canceled jobs stands at the time they were saved (B891). This replaces the canceled part of B105 and B580
- [x] Given filters picked on the phone, when they are saved, then the list of saved sets has them; and a push that Expo took keeps its ticket, so a phone that is gone is forgotten (B892)
