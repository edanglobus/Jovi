# Tasks: pass a job to another business

Status: approved
Spec approved by: Edan, on 2026-12-26

Each API row starts by writing its own `b<number>.md` (doors, locks, readers), as `b653.md` did.

1. **B661** API: linking, the one-time code, offers to a linked business, the copy, statuses, edits, take back, give back, cancel, the customer
   on the copy, the 100% limit when the job is given out and when the share changes (after B656). db-migration skill, db and security review. May split in two PRs: linking and copy, then the endings
2. **B723** API: close with two splits, never over 100%, confirming a pay agreed later, the money at the sender, corrections, Insights (after 1, B659, B665, B718). db and security review
3. **B724** API: the receiver reads the balance, its group in Jobs to settle, the settle-up notice (after 2)
4. **B725** Link page: Send one of your techs, and the web app's "Put this job in your business", also with a new account (after 1, 2, 3; its limits: `b661.md`)
5. **B726** Phone, both sides (after 2, 3, B657, B715)
6. **B727** Web, both sides (after 2, 3, B658)
7. **B728** Later: one net balance for jobs both ways, and passing on to a third business

Nothing shows on the page or in the apps before 1 to 3 are done: a passed job must be able to finish.
