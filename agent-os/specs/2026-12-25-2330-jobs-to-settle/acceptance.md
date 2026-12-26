# Acceptance: jobs to settle

- [x] Given a done job with entries after the tech's last settle-up, when the list opens, then it is under that tech with its amount
- [x] Given that tech is settled up, when the list loads again, then those jobs are gone, and one with an unpaid invoice stays under Customers
- [x] Given a done job with an unpaid invoice sent today, when the list opens, then it is under Customers owe you; when it is marked paid, it leaves
- [x] Given a job open with both the tech and the customer, when it is counted, then All counts it once and each side once
- [x] Given a tech with 6 jobs, when the group is summed, then the lines add up to its title, and to `listBalances`
- [x] Given a corrected job, when it shows, then its amount is the sum of its open entries
- [ ] (B665, B666) Given a job that waits for its pay, when the list opens, then it is under Pay to set and in no total
- [x] Given a person who left with an open balance, when the list opens, then they are in it
- [x] Given a canceled job, or a job the owner did alone and was paid for, when the list opens, then it is not in it
- [x] (Autopilot default) Given an owner with an open balance that is not 0, when the list opens, then they have a group with `listBalances`' balance, without their jobs that sum to 0
- [x] Given no open money, when the list opens, then it says "All settled"
- [x] Given only done jobs have unpaid invoices, when the list opens, then Customers owe you equals the Unpaid and Insights totals, and tech titles equal `listBalances`
- [x] Given a caller without `balance.view_all`, then 403; without `job.close` or `team.manage`, then that group is left out; without `settlement.manage`, there is no Settle up (`team.manage` comes with Pay to set, B665)
- [x] Given another business, when it asks, then 404
- [x] Given 1,000 open jobs, when the list opens, then the number of queries is the same as for 10 jobs, and each group has at most 50 jobs
- [x] Given a phone without signal, when the list opens, then the saved list shows with its time, and the buttons don't send
- [x] Given an open Settle up or Mark paid, when the business changes or the list is refused, then its name and amount are gone and nothing is sent
- [x] Given Techs or Customers is on, when its last group leaves, then All is on and the other groups show
