# Acceptance: jobs to settle

- [ ] Given a done job with entries after the tech's last settle-up, when the list opens, then it is under that tech with its amount
- [ ] Given that tech is settled up, when the list loads again, then those jobs are gone, and one with an unpaid invoice stays under Customers
- [ ] Given a done job with an unpaid invoice sent today, when the list opens, then it is under Customers owe you; when it is marked paid, it leaves
- [ ] Given a job open with both the tech and the customer, when it is counted, then All counts it once and each side once
- [ ] Given a tech with 6 jobs and one entry without a job, when the group is summed, then the lines add up to its title, and to `listBalances`
- [ ] Given a corrected job, when it shows, then its amount is the sum of its open entries
- [ ] (B665, B666) Given a job that waits for its pay, when the list opens, then it is under Pay to set and in no total
- [ ] Given a person who left with an open balance, when the list opens, then they are in it
- [ ] Given a canceled job, or a job the owner did alone and was paid for, when the list opens, then it is not in it
- [ ] Given no open money, when the list opens, then it says "All settled"
- [ ] Given only done jobs have unpaid invoices, when the list opens, then Customers owe you equals the Unpaid and Insights totals, and tech titles equal `listBalances`
- [ ] Given a caller without `balance.view_all`, then 403; without `job.close` or `team.manage`, then that group is left out; without `settlement.manage`, there is no Settle up
- [ ] Given another business, when it asks, then 404
- [ ] Given 1,000 open jobs, when the list opens, then the number of queries is the same as for 10 jobs, and each group has at most 50 jobs
- [ ] Given a phone without signal, when the list opens, then the saved list shows with its time, and the buttons don't send
