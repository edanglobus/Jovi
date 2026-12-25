# An owner closes a tech's job on the phone

Backlog: B522

## What

Point 4 of Edan's QA pass (issue #914): close a job without going around. The web can close a tech's job since B321 and
B521, the API since B508. On the phone the owner job page has Edit job only, so the owner had to call the tech or go to
a computer.

The owner job page gets **Close job**. It opens the page a tech closes on (B353), in the owner's words: "Dani has it",
"Dani paid", "Dani keeps", "You keep".

## Rules

- The button shows when the web shows it: `job.close` in the job's business, and the job is Arrived, or Accepted or On
  the way for who sees all jobs. One shared rule (`closeShown`); the API decides
- The close and its preview are sent for the tech the owner saw (`techId`, B535). Another tech took it: nothing closes
- An owner's own job opens the tech's page as before, in the tech's words
- With no network the close waits on the phone and sends by itself (F15), like a tech's
- Closed: the owner job, Jobs, Today and the calendar read again, and the page goes back to where it was opened from

## Design

No new look: the approved Close the job page (`design/v4/ux-review/phone-close-job.png`) with the words of the web's panel.
Edan asked on 2026-12-18 to make missing screens in the existing style.

## Not here

- Cancel as the owner: it is the dispatch buttons' row
