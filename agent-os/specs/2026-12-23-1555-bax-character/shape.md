# Shape: Bax, the product's character

Edan on 2026-12-23: "something different that will attract attention like a character of the product", and
"add him into the app ui like a professional designer". He approved the character and all 15 screens the same day.
Pictures: `design/v4/bax/`, Figma page 09 (412:36).

## Who he is

A blue metal toolbox with amber work gloves. Calm, a bit cocky, on your side, short on words. He says "I" and "you",
under ten words, the useful part first: "Quiet. Too quiet.", "Keep working. I saved it."

## Rules

- One Bax per screen. Never stretched, recolored, tilted or over a button
- Five forms: full body (from 160 px), peeking (from 120), sticker (from 64), face (from 32), moving
- **Peeking**: the cut under his body sits exactly on the card's top edge and only the fingers hang over it. In the
  picture the edge is at 50.5% of the height. Any gap makes him float (Edan asked for this fix)
- **Moving** only when a job is closed. With reduced motion on, show the still `paid` pose
- Never in tables or lists of amounts, payment problems, errors that lost work, or deleting something
- Never on what the business's customers see (receipts, estimates, approve page, messages): those carry the business's name
- He is decoration: hidden from screen readers. The title and text say everything without him
- The name and every line go through i18n. `Bax` is easy to change, as `PRODUCT_NAME` is

## Rows

- **B540** One `Bax` component per app (web and phone), with `pose` and `size`, behind the UI door. It holds the
  pictures, the peeking edge and the reduced motion rule. Pictures come from `design/v4/bax/poses`, in the size each app needs
- **B541** Phone: start, welcome, first day, no jobs, no internet, help
- **B542** Phone: new offer on the tech's Today
- **B543** Phone: closing a job. `idle` while the tech checks the amounts, then `cheer` once, then `laugh`. The split shows
  at once and never waits for him. Next job works during the movement
- **B544** Phone My month: "Your best month yet" when this month's pay passes `bestMonth`, which the API already sends
- **B545** Web: log in (Bax on yellow replaces the phone picture), first day, no jobs
- **B546** The invite email to a tech gets the `wave` picture, hosted by us, with text that works when pictures are off
- **B547** Notices on the phone show his face: new job, job split, settle-up day
- **B548** Phone: setup finished, waits for the phone setup (B473)

## Small choices (Claude's, easy to change)

- The start screen shows him only while the app loads; it never makes loading longer
- Moving clips load after the screen, so the phone's size limit (B515) is checked in B540 and B543

## Before going public

A trademark and likeness check of the name and the look, together with the check of the product name.
