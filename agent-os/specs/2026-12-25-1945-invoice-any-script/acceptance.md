# Acceptance: the invoice PDF writes names in any main script (B453)

Each line becomes one test with the same words, through the real writer. "Reads" is the text in seen order, left to
right on the paper.

## Letters

- [x] Given names in Hebrew, Arabic, Chinese (simplified and traditional), Japanese and Korean, when the PDF is built, then nothing is missing, no "?" is printed and each letter can be read back
- [x] Given such a name as the business name (bold), then nothing is missing, and Chinese, Japanese and Korean letters are drawn with an outline; in normal text they are not
- [x] Given an emoji, a Thai and a Hindi letter beside Hebrew, then each of the three is "?", `missing` is 3 and the Hebrew is printed
- [x] Given invisible direction marks and joiners in a text (also U+200B, U+2060, U+FEFF and variation selectors such as U+FE0F), then they are not counted as missing and print no "?"
- [x] Given only letters Inter has, when the PDF is built, then only Inter fonts are in the file and its unpacked streams are the same as before this change

## Right to left

- [x] Given "דני כהן", then it reads "ןהכ ינד"
- [x] Given "דני Plumbing 24/7", then it reads "Plumbing 24/7 ינד"
- [x] Given "Ben (בן) Cohen", then it reads "Ben (ןב) Cohen"
- [x] Given "דירה 12 (קומה 3)", then the numbers keep their digit order and the brackets open and close around "קומה 3"
- [x] Given "محمد ١٢" and "محمد ۱۲۳", then the numbers read "١٢" and "۱۲۳", not turned around
- [x] Given "ببب", then its three letters are three different joined forms
- [x] Given a direction override (U+202D or U+202E) in a text, then it is left out and turns no number around
- [x] Given a zero width non-joiner or space between two Arabic letters, then they do not join
- [x] Given a mark the font of its letter lacks, then it is drawn from its own font, not as an empty box
- [x] Given Hebrew with vowel points, then every point is printed and stays with its letter
- [x] Given a note with a Hebrew line and an English line, then each line has its own direction

## Lines and cells

- [x] Given a 200 letter Hebrew item, when it wraps, then its first words are on its first line and no line is wider than the Item column
- [x] Given a 200 letter Chinese item with no spaces, then it wraps inside the column, no line starts with "。" or "，", and the next row starts under its last line
- [x] Given one Hebrew or Arabic word wider than the column, then it is cut inside the column and no letter is lost
- [x] Given a Hebrew label in the sums, then it ends at the same right edge as the English ones
- [x] Given Hebrew in the address or an item, then the text starts at the column's left edge
- [x] Given a 1,000 letter Hebrew note that starts near the page's end, then it goes on to the next page and no letter is lost

## Loading and limits

- [x] Given a new writer, when only Latin invoices are built, then no Noto file is read; when a Hebrew one is built twice, then only the Hebrew files are read, each once
- [x] Given a font file is not there, when the writer is made, then it throws
- [x] Given 50 items of 200 Hebrew, Arabic or Chinese letters, then every row is in the PDF and it is under 1 MB
- [x] Given 50 items of 200 Arabic letters, when the PDF is built, then other work runs between its rows
- [x] Given a note that is one word of 1,000 Arabic letters, when the PDF is built, then other work runs between its lines
- [x] Given one document with all five scripts, when it is built twice, then the bytes are the same

## Permissions

No change: who may send, resend and open an invoice stays as in B410.

## Checked by hand

- [x] The built bundle (`pnpm --filter @jovi/api build`) starts and has every font and license in `dist/fonts`
- [x] A rendered invoice with all five scripts was looked at: joined Arabic, order, bold, nothing touches

Out of scope: see `shape.md`.
