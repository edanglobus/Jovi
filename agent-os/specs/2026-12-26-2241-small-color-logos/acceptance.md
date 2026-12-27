# Acceptance: logos with few colors print on the invoice PDF (B784)

Each line becomes one test with the same words. Tests are written before code.

## The PDF (`integrations/pdf/pdf.test.ts`, real small pictures made in the test)

- [ ] Given a see-through PNG with a palette of 1, 2 or 4 bits, when the PDF is written, then the logo is drawn with each pixel's own color and see-through value, and `logoLeftOut` is not set
- [ ] Given such a PNG whose width does not fill its last byte, when the PDF is written, then each row still starts at its own first pixel
- [ ] Given such a PNG with each of the five row filters, when the PDF is written, then its pixels are the same as with no filter
- [ ] Given such a PNG with fewer see-through values than colors, when the PDF is written, then the other colors are solid
- [ ] Given one document and such a logo, when the PDF is written twice, then the bytes are the same
- [ ] Given such a PNG of 2000 x 2000, when the PDF is written, then the logo is drawn

## A hostile file (same test file)

- [ ] Given such a PNG with an unknown row filter, a pixel with no color in the palette, or more see-through values than colors, when the PDF is written, then it does not throw, has the business name only and says `logo_not_drawn`
- [ ] Given such a PNG that is cut off, unpacks to more or less than its size says, or has over 4 million pixels, when the PDF is written, then it does not throw, has the business name only, says `logo_not_drawn`, and pdfkit never gets the picture
- [ ] Given an interlaced see-through PNG with a palette, when the PDF is written, then it has the business name only and says `logo_not_drawn`

The last line takes the place of the "palette of 4 bits" row in B454's test "Given a PNG with a see-through
color that pdfkit draws wrong": that picture is now drawn, or refused for its own fault. Its "interlaced
gray" row stays.

## Permissions

No change: no route, table or role is touched. Which logo is read is covered by B454.

## Out of scope

- Interlaced see-through PNGs, gray and RGB ones too: rare, still the name only
- Saving the logo again on upload, WebP or SVG
- Making PDFs already saved again
