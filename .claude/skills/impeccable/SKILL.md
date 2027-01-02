---

name: impeccable
description: Use before you design, redesign, critique, animate or polish any screen, web or phone. Design director's method so the result looks made by a person for this trade, not by AI.
---

# Impeccable, for our app

The design method of Impeccable (Apache 2.0, by Paul Bakaus) cut down to what we use, with our
rules on top. What we took, from which version, and what we left out: `SOURCE.md`.

## Our rules win

Where a file in `reference/` says something else, follow this list:

1. **The approved look stays**: `design/v4/README.md`, `@jovi/tokens`, `@jovi/ui`. No new color, font, radius,
   shadow or button look from this skill. A better idea than an approved screen goes to Figma and
   to Edan first ("Figma first" in `design/README.md`)
2. **One look for web and phone**: same names, words, order and colors on both. iPhone and Android share it
   too: Lucide icons and our own controls, not SF Symbols, Material or Dynamic Color. Keep what the
   system owns: back gesture, safe areas, keyboard, text size, reduced motion
3. **Font**: Apple's system font, Inter elsewhere. It was chosen, so don't "fix" it
4. **Approved on purpose**, even if a file calls it a cliché: pill buttons, 14 px text on the web, capital column labels, the breadcrumb
   above a title, the numbers strip, backgrounds, Bax, first rows that rise 8 px, the small press spring
5. **Bax** only in the places of `design/v4/bax`. He never stands in for a clear sentence
6. **Spec first, test first, words in i18n**, glossary words, sizes and colors from tokens, start/end not left/right
7. **No new package for a visual effect.** Motion uses `packages/ui/src/motion` (phone) and CSS (web). The web's first
   load has a budget (`scripts/web-bundle.mjs`), the phone bundle a limit in CI. A real need for a
   package is a question for an ADR, with its size
8. Reduced motion turns movement off. Nothing loops, except the approved Bax clips and the live dot of the owner's Today

## How to work

1. **Frame it** in four lines, in the spec's `shape.md`: who (a tech in a van with one hand free, an owner with a customer
   on the phone), the one question the screen answers, the one action, what must not change.
   New screen or flow: `reference/shape.md`. Decide small things yourself
2. **Look before you judge**: the approved picture, the Figma node, and the screen as it runs now with real
   data. Read the neighbor screens
3. **New screen or a real redesign: three structures**, not three colors. Vary what leads, how it is
   grouped and how much shows at once. Pick one and write why in one line
4. **Read `reference/craft-floor.md` and `reference/operate.md`**, then only the files the problem needs (table below)
5. **Draw or build** with the real components. New look: Figma. Approved look: the `new-screen` skill
6. **Critique your own render** with fresh eyes: the test below, then the scores and people of
   `reference/critique-rubric.md`. Fix everything that blocks or slows someone down, and look again
7. **Polish last**: `reference/polish.md`

| Problem                              | Read in `reference/`         |
| ------------------------------------ | ---------------------------- |
| Crowded, too many choices            | `distill.md`, `layout.md`    |
| No order, everything the same weight | `layout.md`, `typeset.md`    |
| Too loud                             | `quieter.md`                 |
| Unclear words, errors, empty states  | `clarify.md`                 |
| First day, setup                     | `onboard.md`                 |
| Motion, feedback                     | `animate.md`, "Motion" below |
| Flat at a moment that matters        | `delight.md`                 |
| Phone behavior                       | `ios.md`, `android.md`       |
| Check a finished phone screen        | `audit-native.md`            |

## Does it look made by AI?

Answer from the picture, not from the code. One "no" means go back to step 3 or 4.

- Would a locksmith's owner know in three seconds what needs them today? Cover the logo: is it still
  clearly for people who run jobs, or could it be any dashboard?
- Is one thing clearly first? AI gives every block the same card, size and weight
- Does each box earn its line? Try space first. Never a card in a card
- Is everything said once? Cut a subtitle that repeats the title, a count that is already shown, an icon next to every label
- Are the data real: a long name, $1,240.50, a job with no tech, 14 jobs in a day, none? "Acme" and "$100" hide the problems
- Do the edges line up, numbers to the right, the same gap for the same relation?
- Are the words what a person would say to a tech? No "Seamlessly", "Manage your", "Oops", emoji or exclamation marks
- None of the usual tells: purple or blue gradients, glow, glass as decoration, a colored bar down one side of a
  card, three equal icon cards, a badge on everything, a chart nobody asked for

## Motion

- It answers "did it work?" or "where did it go?". Otherwise leave it out
- One thing moves at a time in one area. Rows and cards keep their size when a state changes: swap the text in place
- 100 to 250 ms for daily actions, leaving faster than arriving, and never make a tap wait
- Under about a second of loading show nothing new. Longer: `LoadingState`, with words that are true

## Before you say it is done

Real browser or phone picture, looked at by you: web at 1280 and 390, phone, Light and Dark, large
text, a long name, empty, loading, error, offline, keyboard focus, reduced motion. Put before and after
in the PR. Say what you did not check; a browser is not an iPhone.

Standards: @agent-os/standards/mobile/ui-and-design.md @agent-os/standards/global/constants-and-text.md
