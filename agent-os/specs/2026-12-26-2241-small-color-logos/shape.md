# Shape: logos with few colors print on the invoice PDF

Backlog row B784. Follow-up of B454 (`2026-12-26-1700-invoice-logo`, #1009), which prints the name only.

## Problem

pdfkit 0.21 mixes up the see-through part of a PNG with a palette and under 8 bits per pixel (16 colors
or fewer). Logo shrinking tools save many small logos this way, so B454 refuses them.

## Way

pdfkit draws the same picture right at 8 bits. So the pdf adapter makes an 8 bit copy and gives that to pdfkit:

1. All checks of B454 run first, as today: parts, size header, palette, 4 million pixels, unpack with a hard cap
2. Only for a palette, 1, 2 or 4 bits, a see-through part and not interlaced: undo the row filters, write
   one byte per pixel, same palette and same see-through part. No RGBA: one byte per pixel is enough
3. Pack it (`node:zlib`, async) as a new small PNG: size header, `PLTE`, `tRNS`, one `IDAT`, `IEND`.
   Nothing else of the file is copied

- One pure function in its own file in `integrations/pdf`. The check in `picture.ts` answers the bytes to
  draw, or null, in place of true or false. Every other picture goes on with its own bytes, unchanged
- No new dependency, no change to the port, the upload, the database or the app
- Not chosen: saving the logo again on upload. It changes the person's file and misses logos already there

## The picture is not trusted

- The copy is at most 8 MB (4 million pixels and a filter byte per row), known from the header before any memory is taken
- One pass over the pixels. A 2000 x 2000 one took 17 ms, and pdfkit drew the copy right (tried on Node 22, pdfkit 0.21.0)
- An unknown row filter, a pixel with no color in the palette, or more see-through values than colors:
  refused, name only, `logo_not_drawn`. It answers null and never throws: the check runs outside the
  writer's `try`, so a throw would stop the invoice
