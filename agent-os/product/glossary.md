# Glossary

Use these words in code, UI and docs. One name per idea. If you need a new term, add it here first.

| Term              | Meaning                                                                     | Code name                                 |
| ----------------- | --------------------------------------------------------------------------- | ----------------------------------------- |
| Business          | A locksmith company using Jovi. Every row belongs to one                    | `business`, `businessId`                  |
| Owner             | Person who runs the business. Full access                                   | role `owner`                              |
| Technician (tech) | Does the jobs. Usually a subcontractor                                      | `technician` (never "worker", "employee") |
| Customer          | Person who needs the locksmith. Gets SMS, has no account                    | `customer`                                |
| Job               | One service call at an address                                              | `job` (never "task", "order", "ticket")   |
| Job type          | Kind of job (lockout, rekey...). Defines fields and default duration        | `jobType`                                 |
| Offer             | A job sent to a tech who can accept or decline                              | `jobOffer`                                |
| Dispatch          | Choosing a tech and sending the offer                                       | `dispatch`                                |
| Status            | Where a job is: new, offered, accepted, on_the_way, started, done, canceled | `JobStatus`                               |
| Close             | Finish a job with price, parts and payment method                           | `closeJob`                                |
| Parts cost        | Money spent on parts. Goes back to whoever paid, before the split           | `partsCents`                              |
| Split             | How the job money is divided between business and tech (e.g. 65/35)         | `split`, `SplitRule`                      |
| Ledger entry      | One money line for a tech. Never edited, only added                         | `ledgerEntry`                             |
| Balance           | What the business owes the tech or the tech owes the business               | `balanceCents`                            |
| Settlement        | Paying off a balance for a period                                           | `settlement`                              |
| Cents             | All money is a whole number of cents                                        | `Cents`, fields end in `Cents`            |
