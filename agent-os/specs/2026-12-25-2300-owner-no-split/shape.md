# Shape: no split when the owner does the job (B641)

Edan, 2026-12-25: an owner who closed their own job saw "You give the business $91". Edan's choice: no split, all goes
to the business, and the owner never owes the business for a job.

## The rule

The job's tech has the business's `owner` role when the job is closed. Then, whatever was typed or set:

- the percent is 0: the job's, the job type's and the member's percent don't count
- the business has the money and paid every part, so the balance does not move and a later correction of the amount
  stays right with no new column

`identity.split_percents` answers `tech_owns`, so the close, its preview and the tech share preview read it at one
door, with the job locked. `jobs.booked_in` alone says it in SQL (a job percent of 0), so its answer keeps its shape. The API applies it in the ledger module (`splitClose`, `pickSplitPercent`). Booked work in
Insights counts the same way.

## Words

Phone: "Customer paid" and "Goes to the business", title "Job closed". Web: "Goes to your business". It is the whole
amount, parts and all, so it does not say "keeps". Both know it from the
answer: a percent, a share and a move of 0. So a tech at 0% sees the same, which is as true. No contract change.

## Deploy

The database goes first: an API from before splits as it did, and this API needs `tech_owns`. Staging and prod have no
migration job yet, so there the migration is applied by hand before the API.

## Out of scope

- The screens that show or set a tech's percent (the job's tech share, Team, the business default's text, Insights of one
  tech) still show a percent for an owner that no close uses: B690
- A corrected amount of such a job moves no balance, so, like every correction with no difference, it writes no ledger
  line: the reason is not kept, the audit log has the change

- Jobs closed before stay as they are: the ledger is append-only. The owner can clear the balance with a settle-up
- The form still asks who has the money and who paid parts; the answer changes nothing for an owner
- Changing the tech share of a closed job by hand still counts, also for an owner's job
