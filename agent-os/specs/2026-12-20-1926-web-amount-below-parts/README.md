# Web amount correction below the parts cost (B267)

When the owner saves a correction below the job's parts cost from the web job drawer, the API
(B78) answers 409 `parts_above_amount_not_confirmed`. The drawer then asks the close's question
("Are you sure? The parts cost more than the job.") and Save anyway sends the same correction
again with `confirmPartsAboveAmount: true`.

Files: `acceptance.md`, `shape.md`, `standards.md`, `tasks.md`.
Design: `design/web/new-job-edit-money-fixes-erase-and-setup-web/jobs-job-drawer-amount-below-parts.png`
(`222:11271`).
