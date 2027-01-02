# Shape: 24-hour or AM/PM (B1040)

Edan, 2027-01-02: "Add also in the settings that a user can pick the type of the clock he want 24h or am pm".

## Decisions

- **Where**: Appearance (Settings on the phone), a **Clock** card between Look and Background, in the look of the other
  choices: two small pictures, "2:30 PM" and "14:30". A press is on at once
- **Whose**: each person's own, kept on the device as a plain word (`jovi.clock`), like Light and Dark. AM/PM until someone picks
- **What follows it**: every time the two apps show, hour columns and hour ranges, and the time pickers
- **What doesn't**: what other people read or the server writes: emails, receipts, link pages, job text copied to paste in
  a chat, exported files, and the line of a push on a locked phone. They stay AM/PM
- One place words a time: `packages/shared/src/format/clock.ts`. The API never sets it, so its words can't change.
  `scripts/clock-words.test.mjs` fails when an app makes its own clock words
- Midnight is 00:00, hours have two digits ("09:05"), and a range says both ends in full ("17:00–18:00")
- The phone's tabs stay open under the page, so they are drawn again when the clock changes

- The phone's own row and page are named "Look and clock" in the new look, so the clock is found there
- An iPhone's wheels have no 24-hour switch, so they get a British locale. To try on a real iPhone

## Out of scope

- A push in the person's clock: the server would have to keep the choice (a column and a route). Add it if someone asks
