# The little things: tooltips, notifications and small messages

Edan, 2026-12-27: "Also think about tooltips, the notification messages, and stuff like that, like the
little things. that make everything matters for the user."

## What we found

- **Tooltips**: the web used the browser's own (slow, gray, never from the keyboard) on a few buttons, none on
  most icon buttons. The hours chart said its numbers nowhere to see
- **Notifications**: a push said "Job taken" with nothing under it. The list said the same, and the
  business's name in every row, also for a person with one business
- **The web's bell** never said that something is new, and a notice about no job stayed new for good
- **Small messages** talked like a computer: "No change was confirmed. Try again before continuing.",
  "Couldn't complete export records", "Agenda couldn't load", and "Are you sure?" over a question

## What we do

1. One `Tooltip` in `@jovi/ui/web`: dark, after a moment, at once from the keyboard and from one to the next,
   Escape closes it. Icon-only `Button`s, the menu folded to icons, `Menu`'s three dots, arrows, copy and
   remove have it by themselves. A cut name shows whole; a calendar block its whole address
2. A push and a row say what happened, and the push says what it means for the person. Never a customer, a
   street or an amount on a locked phone
3. The bell counts what is new on the web too. "Mark all read" in the panel
4. A message says what happened and what to do. No word a person wouldn't say

## Not in this

- "New, changed or canceled job" stays until a new job has its own notice (B863)
- Tooltips on the phone: a finger has no hover, so nothing is said only in a tooltip
