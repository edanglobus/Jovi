# Shape: the invoice PDF writes names in any main script (B453, light F16)

`../2026-12-22-2107-invoice-pdf-email` (B410) printed `?` for each letter Inter lacks, as Hebrew and Arabic also
need right-to-left layout. This adds the fonts and that layout. All inside `apps/api/src/integrations/pdf`: the
port, the callers, the contract and the database do not change.

A throwaway build of the real layout was made and looked at on 2026-12-25; numbers marked "spike" come from it.

## Fonts

Byte copies in `fonts/`, as Inter is, all under the SIL Open Font License 1.1:

| Script                    | File (from `@expo-google-fonts/noto-sans-*`) | Size    |
| ------------------------- | -------------------------------------------- | ------- |
| Hebrew                    | `NotoSansHebrew` Regular and Bold, 0.4.1     | 0.1 MB  |
| Arabic (also Persian)     | `NotoSansArabic` Regular and Bold, 0.4.3     | 0.4 MB  |
| Chinese, Japanese (+kana) | `NotoSansSC` Regular, 0.4.4                  | 10.6 MB |
| Korean                    | `NotoSansKR` Regular, 0.4.4                  | 6.2 MB  |

- 17 MB more in the image, 9.5 MB packed in git, once. The npm packages hold 9 weights each: over 150 MB in every
  install and CI job, so they are not a dependency
- **Not** the woff2 files of `@fontsource` (6 MB): unpacking the rare Chinese letters took 300 ms and 120 MB, and
  `pdfkit` parses a font again for each PDF. A TTF took 10 to 40 ms and its own size in memory
- **No bold for Chinese, Japanese and Korean**: the Regular letters get a thin outline in the text color (3% of the
  size). It reads as bold (spike) and saves 17 MB
- **No own Japanese font** (5.7 MB): the Chinese one has kana and all its kanji but 368 rare ones (such as
  𠮷, a rare form of 吉 in names), which print as `?`. Some kanji (直) have the Chinese form. A name in kanji alone does not say which language it is
- Licenses: `LICENSE_FONT` stays Inter's; each Noto font gets `LICENSE_FONT_NOTO_<HEBREW|ARABIC|SC|KR>`. `tsup`
  already copies the whole folder

## Which text takes the new path

Text whose every letter is in Inter is drawn exactly as today: **same bytes** as before (spike: equal), so a resend
of a sent invoice changes nothing. Any other text goes through one new file, `any-script.ts` (the
font files and which font has a letter are in `fonts.ts`):

1. **Clean** as today (NFC, tabs, new lines). Invisible signs (Unicode `Default_Ignorable_Code_Point`: U+200B to
   U+200F, U+202A to U+202E, U+2060 to U+2069, U+FEFF, variation selectors such as U+FE0F) are not missing letters:
   they steer the layout and print nothing. The direction overrides U+202D and U+202E are taken out: they turn
   numbers around ("00.05$" printed as "$50.00") and no name needs them
2. **Order**: Unicode bidi levels from `bidi-js` 1.1.0 (MIT). Each line of the input has its own
   direction, from its first strong letter: "דני Plumbing 24/7" starts at the right, "Ben (בן) Cohen" at the left
3. **Wrap** in reading order, before any turning around, with `linebreak` 2.2.0 (MIT). It is the version `pdfkit`
   already brings, now a direct dependency. Chinese breaks between letters and never starts a line with "。". A
   word wider than the cell is cut between whole letters (`Intl.Segmenter`), never between a letter and its mark
4. **Runs**: each line splits where the level or the font changes. Font of a letter: Inter if it has it, else by
   script. Spaces and marks stay in the run before them, if its font has them
5. **Draw** the runs left to right in seen order. In a right-to-left run brackets are mirrored

### Traps the spike found

- `pdfkit` draws a text word by word, so Hebrew words come out in the wrong order: pass `features: []`, it then lays
  out the whole run
- `fontkit` turns every run in an Arabic font around, also numbers: ١٢ printed as ٢١. **A left-to-right run in the
  Arabic font is drawn letter by letter**
- `fontkit` does not turn a right-to-left run with no Hebrew or Arabic letter (") - ("): turn it by hand

## Layout

- Columns, sizes and sides stay. A right-to-left text in a left column starts at the column's left edge, as the rest
  of the paper is in English; right columns end at the right edge. The order inside the text is right to left
- One line height and one baseline: Inter's, so rows and mixed lines stay even (spike: nothing touches)
- `height` counts the same wrapped lines that `text` draws, so a row is never cut
- A long note goes on to the next page line by line (`pdfkit` does this only for its own wrapping)

## What still prints as `?`

Emoji, Thai, Hindi, Armenian, Georgian and every other script, and the rare letters the fonts lack. Each counts in
`missing`, as today, and only the count is logged.

## Loading, memory, time

- At start: Inter is read as today; the other files are only checked to be there, so a broken image fails the CI
  `/health` smoke test and not the first Hebrew invoice
- A script's file is read at its first letter and kept for the life of the process: at most 17 MB of the 512 MB
- Add up the words to find the break, then measure the line itself as it is drawn. A too long word is cut by measuring
  its first part joined: Arabic letters measured alone are narrower, and the spike's lines ran out of the column
- `pdfkit` takes a parsed font, so a Noto font is parsed once per process, not once per PDF
- The writer lets other work run after each item row, and between the lines of the note and the questions line

| Spike, this machine (`tsx`)   | Time          | File   |
| ----------------------------- | ------------- | ------ |
| Latin invoice, as today       | 60 ms         | 10 KB  |
| All five scripts, first time  | 270 ms        | 37 KB  |
| All five scripts, again       | 170 ms        | 37 KB  |
| 50 lines of 200, Hebrew       | 0.7 s         | 39 KB  |
| 50 lines of 200, Arabic       | 1.2 s         | 117 KB |
| 50 lines, 3,000 Chinese signs | 0.8 s, 222 MB | 652 KB |

Memory of the whole process: 127 MB after Latin invoices, 160 MB with all fonts, up to 290 MB after the largest ones.
The queue builds one PDF at a time, so this holds. As built, the largest invoices take 0.2 to 1 s. The longest
block measured is about 0.12 s, at a font's first use (a note that is one Arabic word of 1,000 letters, or all five
scripts); after that such a note blocks for 0.03 to 0.07 s.

Limit: about 5,000 **different** Chinese signs in one invoice pass 1 MB, and the writer throws as today. A real
invoice has a few hundred.

## How tests read the PDF

- `pdf.test.ts` already maps glyphs back to letters (ToUnicode). That gives the text **in seen order**, so "דני כהן"
  reads "ןהכ ינד". The helper also gives each run's x and font name, for sides, fallback and wrapping
- Arabic joining: the three ب of "ببب" must be three different glyph codes
- Some dotted Arabic letters share a base glyph (ي and ت), so read or copied text can have the wrong letter while
  the print is right. Tests use words without them ("محمد"). `ActualText` was tried as a fix and broke the text
  order in Poppler, so it is left out
- The builder also looks at a rendered page (`pdftoppm`) and says so in the PR

## Decisions (autopilot, small and reversible)

One Chinese font for all Han letters; outlined bold; left columns stay left.

## Out of scope

Invoice words in Hebrew ("INVOICE", "Total due") and a mirrored page (Israel market), other scripts and emoji, the
exact Japanese and Traditional Chinese letter forms, right text when copying dotted Arabic, the estimate page and
emails (the browser and mail apps have the letters).

## Touches

`apps/api/src/integrations/pdf`, `apps/api/package.json` and `pnpm-lock.yaml` (`bidi-js`, `linebreak`), and the list of
adapter files in `apps/web/src/features/legal/legal.dom.test.tsx` (both new files are helpers, no company). No tables, no
routes.
