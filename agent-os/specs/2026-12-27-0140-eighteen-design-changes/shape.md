# Shape: the 18 design changes, phone and shared parts

Edan, 2026-12-27: "try to do all 18 for near release", then "Test everything you do". A designer's review of the pilot build
with before and after pictures: `/mnt/project-files/jovi/design-opinion-1227/`. Figma frames follow after the code.

The numbers are the ones Edan saw. This spec holds 1, 2, 3, 4, 6, 7 (phone), 12, 13 (phone), 14, 15 and 18. The web pages
(7, 8, 11, 16) and the phone's ways around (5, 9, 10, 17) have their own specs.

## 1. The address comes first (phone, the tech's job page)

The head card shows the address over Directions: the street strong, the city under it. "Know before you go" comes before the
business's name. Contact details stays where it is, as it copies the address and the phone.

## 2. Closing starts with the price told (phone, tech and owner)

- As on the web (B321): until the person types, the price is the job's `quotedPriceCents`, also when that read lands after the
  page opened. The label says "Price told on the phone" while it is that price, else "Price"
- How they paid is never guessed, so Close job still needs a press on it
- The split card comes right after. Tax is a row over Parts and Photo: its rate or "No tax", and Add or Edit opens the field.
  A wrong rate, or a saved rate that couldn't be read, opens it by itself: nobody closes without seeing it
- A job with no told price starts empty, as today

## 7. A message after Assign (phone)

Assigning or moving a job closes the sheet and shows "Lucy Hart sent to Chris" with Change over the tab bar, for 6 seconds.
Change opens "Change the tech". With no customer name it names the job. It goes when the person logs out, as it holds a name,
and when the job is taken back. It is for the tabs only: a job page under the sheet shows the new tech itself.

## 12, 14, 15. One blue main button, buttons that explain themselves, one look for "chosen" (phone and web)

This changes Edan's choice of 2026-12-22 (white buttons, B364), as Edan approved on 2026-12-27.

- **Main** (`primary`): blue #155EEF with a white label; pressed #0040C1 and 97%. In Dark the link blue with dark words. One
  per page, plus one per open panel. Second, link and red buttons stay as they are
- **Off**: the main button is gray (#E6E3DC, words #5A6270), not a faded blue. The page says over it what is missing:
  "Add how they paid"
- **Working**: a spinner and a new word ("Closing"). The web's Button gets `loading` and `loadingLabel` as the phone's
- **Chosen chip**: blue line, light blue fill and blue words, in `FilterChips` and `ChoiceChips`, on the phone and the web
- **One per page**: buttons in the rows of a list are second ones. On the web New job is blue on Today, Jobs, Calendar and
  Customers; a page with its own main button keeps New job white
- Not counted as the page's main button: the round New job in the phone's tab bar, and Accept, which each offer card has
- `quietDestructive`, red words with no fill, is new for Cancel job (13)
- The old phone pages (`LegacyButton`) get the same blue main button and the solid red one until they move

## 13. The same button order on every job (phone)

- The main button first (Assign, or Close job once the tech arrived), then the white ones, and Cancel job last, in red words
- The owner's job page gets Cancel job, for an open job and who may (`job.cancel`): the reason sheet of Today opens. The sheet
  and its call move from `board` to a feature of their own, `cancel-job`
- The web's side of this is the thread that works on the web pages

## 3. A tech's Money opens with what they earned

- Order: "You earned this week" (the week of My week, `getOwnWeek`), the balance with a reason per job, Look back last. With
  two employers each has both cards, with its number
- A week that can't be read shows no card: the balance under it already says "No connection" or "Try again"
- A job line reads "House lockout · #1007" and "You took $140 cash, you keep $49" (or "The business was paid $150, you keep
  $52.50"). The owner's page of that tech reads "They took ..., they keep ..."
- The API answers `jobNumber` and `pay` (what was paid, to whom, how, and what the tech keeps) with each line. `pay` is null on
  a correction and on the first line of a job corrected since: the job's money no longer adds up to that line
- Under "You owe the business" a line that adds to it has no sign; one that takes off it has a minus. No sums in the app
- Not here: the settle-up day in the tech's card. A tech may not read that business setting yet

## 4. Closing with no signal shows what the tech keeps

- The usual done page (mascot, the lines, Next job) with the title "Closed and saved" and "No signal right now. It sends by
  itself when you're back online." This replaces "no cheer on a saved close" of B543
- The split is the API's: the preview it answered for this same close before the signal went. With none, the page shows what
  the customer paid and "What you keep shows in Money once it's sent."; the app never works out a split
- A canceled job, and an owner who closes a tech's job, keep the short page

## 6. An owner fixes a closed job from the phone

The closed job's page told everyone, the owner too, to "ask the owner to reopen", which doesn't exist. Who may change a
closed amount now gets **Fix the amount** in the Money card. It opens a sheet: the new price (it starts at the closed one),
the API's split before and after, and a reason the tech sees. Same routes and rules as the web's correction: the old lines
stay, a new line adds the difference, and parts above the price are asked about first. The tech's share and the tax rate
stay on the web. Others read "Closed jobs can't be edited. Tell the owner if something is wrong."

## 18. Large text on the job page

The buttons already stack when large text leaves no room. The four step names then wrapped away from their bars, so only
the step they are on is written: "Step 2 of 4, On the way".
