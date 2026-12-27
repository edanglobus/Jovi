# Shape: "Nice work" (B867)

Edan, 2026-12-27: all four "human touch" ideas; this is idea 3 ("3-nice-work.png" in the project
files), for the Dec 27 22:00 release. A closed job is only money today. Nobody tells the tech it was
good.

## What

- **The owner's page of a done job** (phone and web) has a card about the tech: "Nice work" in one
  press, or "Write to Mike" with own words, at most 300 characters. After it: what was said, and
  whether Mike read it
- **Every hundredth job**: the card says "Mike's 100th job on Servlex". The number goes with the words
- **The tech's Today** shows it on top: who, about which job, the words. It stays until "Got it"

## Rules

- Who sees every job (`job.view_all`) thanks; the tech is somebody else who still works here. A job
  done by the owner, imported, canceled or passed from another business has no card
- One per job, and it can't be changed after it is sent. The same one sent twice counts once
- The tech lost the customer's details at the close (product spec), so their card names the job type
  and number, never the customer
- The hundredth counts done jobs of that tech in that business, up to this job, and says "on Servlex":
  they may have worked together long before
- The words are personal data: never in the audit log, gone when the customer or either person is erased
- Nothing on the job's money, percent or reports changes

## Not here

- A phone notification: it needs its own switch in the settings. Next update
- A list of old thanks, answers from the tech, thanks from the customer
