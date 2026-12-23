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
- Every line goes through i18n, and his name comes from `MASCOT_NAME`

## One place (Edan, 2026-12-23: "remember to make things encapsulated")

His name and look may still change after the trademark check. Then only the brand door changes, never a screen:

- **Code name `Mascot`**, never "Bax", in components, files, keys and tests, as "jovi" is for the product
- **Name**: `MASCOT_NAME` beside `PRODUCT_NAME` in `packages/shared/src/constants/product.ts`. Texts take it as a value
- **Pictures**: `design/v4/bax/poses` and `moving` are the only source. `scripts/brand-mascot.mjs` draws the files of
  both apps and the email from there, in the sizes each needs, as `scripts/brand-icons.mjs` does for the icon
- **Door**: screens import `Mascot` from `features/brand` and pass a `pose` (what he does) and a `size`. They never name a
  file, a frame count or a time. Pose names live once, in `@jovi/shared`
- **Peeking** is `MascotPeek`, which wraps the card: it knows the edge, so no screen sets an offset
- **Moving** is `MascotCheer`: it holds the order of the clips, the times and the reduced motion rule. The close job screen
  only says "closed"
- **Email and notices** ask one function of the API's brand code for the picture's address
- Swap test: other pictures in the source folder and another `MASCOT_NAME`, run the script, and no screen file changes.
  The steps go in `design/brand/README.md`

## Rows

- **B540** One `Mascot` component per app, in `features/brand` beside `AppLogo`, with everything under "One place" below
- **B541** Phone: start, welcome, first day, no jobs, no internet, help
- **B542** Phone: new offer on the tech's Today
- **B543** Phone: closing a job. `cheer` once, then `laugh`, under 5 seconds. No `idle`: the approved close page has no Bax,
  he would sit next to the amounts. One picture with all frames (`moving/closed.webp`), played by `FramePlayer` in
  `@jovi/ui`, so no video or animation package. The split shows at once and never waits for him. Next job works during the movement
- **B544** Phone My month: "Your best month yet" when this month's pay passes `bestMonth`, which the API already sends
- **B545** Web: log in (Bax beside the phone), first day, no jobs
- **B546** The invite email to a tech gets the `wave` picture, hosted by us, with text that works when pictures are off
- **B547** Notices on the phone show his face: new job, job split, settle-up day
- **B548** Phone: setup finished, waits for the phone setup (B473)

## Small choices (Claude's, easy to change)

- The phone's own start screen shows him too, 300 wide on iOS and 160 on Android, which cuts that picture to a circle.
  It needs a new app build; until then the icon shows first
- Phone Help says "Write to us, or look at the questions below." The picture says a person answers within one
  business day, but Edan has made no such promise (spec 2026-12-22-2308-help-screens)
- Invite email: the words of #539 stay (who invited is never named); the picture goes over the business's name
- Notices with his face: `job_offer`, `job_closed` and `week_closed` (there is no settle-up day notice)
- Log in on web and phone: Edan saw him alone on yellow ("I liked more the login with the app and bax with it"), then in
  front of the picture of the app ("make them more synchronized together, and also the title above the phone"). So both
  are one 3D picture, "with-app": same floor and light, he stands beside it, no word covered (first with a hand on
  it; Edan: "just do him near the phone", the other arm down). The title is one line,
  centered over the two. Every page of log in, reset and create account has the same panel (2026-12-23).
  The phone holds 174 KB of him now (limit 180 KB, was 120): the picture of the app alone was 266 KB and is gone
- Phone Jobs with no job at all, or no internet and nothing to show, hides the search and chips, as drawn. The offline bar
  of every tab stays (it counts what waits to send), so his page doesn't say that again: "Connect, then try again to see
  your jobs." Six pictures on the phone are 234 KB (limit 240)
- Web Jobs with no job at all hides the search and filters, as drawn. "Bring in old jobs" is left out until the
  web can import (no row yet), and the text does not mention Excel. This replaces the B101 rule that the page said
  "No jobs match these filters" there; a test of `jobs-page.dom.test.tsx` changed with it
- The start screen shows him only while the app loads; it never makes loading longer
- Moving clips load after the screen, so the phone's size limit (B515) is checked in B540 and B543

## Before going public

A trademark and likeness check of the name and the look, together with the check of the product name.
