# Shape: the business logo on the invoice PDF (B454, light F16)

The PDF of a sent invoice shows the business's logo. API only: no route, no screen, no new key, no new
dependency. Replaces the "Later: the logo" parts of `../2026-12-23-0850-invoice-pdf-paid-logo`.

## Where it sits

- `design/v4/v0-release/web-invoice.png` draws no logo on the paper. Smallest place: top left, right above
  the business name, 10 pt between. The name, address and phone always stay; "INVOICE", number and date
  stay top right
- In a box of 160 x 48 pt, left aligned, shape kept, never cropped, never made larger than 1 pt per pixel

## Which logo

- The `logoId` already frozen in the queue item, the one the email body shows. A retry reads the same one,
  also when the owner replaced it a minute ago (Edan: yes, #795). Its file stays at least a day (B318)
- A logo the owner **removed** is not read any more: Edan's yes is about a replaced one. Name only
- `files.logo_target` answers only the current logo and stays the public link's rule. New
  `files.logo_for_invoice(business, logo)`: the path when the logo is of that open business, `ready` or
  `replaced`, and its file is not removed; else null. No caller only (42501 with one), run by `jovi_api`
- A saved PDF is never made again because of this change or a new logo. Only a send or resend writes a
  file, as today (B410), so a resend of an old invoice saves it with the logo of then
- There is no PDF preview: a draft has no PDF, and the web and phone invoice screens do not change

## How it is read

- `LogoReader` gains `read({bucket, path, signal}) -> bytes`: signs its short link as today, then a GET of
  that link with no key and no redirect. At most 2 MB, counted while reading. Same bucket and path checks.
  Fake and off adapters too
- The files module's door gains `readInvoiceLogo(businessId, logoId, signal)`: bytes, or a reason. `app.ts`
  gives it only to `documentsQueueHandlers` (ADR 0015, fourth use, already names this handler)
- `PdfWriter.write(document, logo)`: `logo` is bytes or null, next to the document, so the text cleaning
  never walks it. The answer says why a logo was left out

## Never a stopped invoice

One read per run, 5 s for the link and the file together. No extra try, no wait.

| What happens                                             | PDF       | Reason logged     |
| -------------------------------------------------------- | --------- | ----------------- |
| No logo                                                  | name only | none              |
| Reader off, logo removed or its file gone                | name only | `logo_missing`    |
| Storage refuses, is down or takes over 5 s, or over 2 MB | name only | `logo_unreadable` |
| Not a PNG or JPG (WebP too), cut off, a trick file       | name only | `logo_not_drawn`  |
| A see-through PNG that pdfkit 0.21 draws wrong (below)   | name only | `logo_not_drawn`  |
| Over 4 million pixels, or 16 MB unpacked                 | name only | `logo_not_drawn`  |
| The PDF with the logo is over 1 MB                       | name only | `logo_too_big`    |

- Log line: ids and the reason (and the error's class name when pdfkit threw), never a link, path, token or name. The email goes out in the same try
- Only the job's own stop signal still stops the run, and a database error still tries again, as today
- **Why no retry for the logo**: a retry may then have another file under the same email key. Since B722
  the provider's answer to that counts as sent, so no invoice is marked failed. At worst the saved PDF
  and the emailed one differ by the logo
- **Drawn wrong by pdfkit**: a see-through PNG with a palette of 16 colors or fewer (small files from logo
  shrinking tools; drawn from an 8 bit copy since B784), and an interlaced gray or RGB one with one clear
  color. The usual PNG is fine
- **WebP**: the `logos` bucket takes only PNG and JPG, and pdfkit draws only those. Nothing to convert
- **Size**: the 1 MB limit stays (B704). Too big with the logo: built again without it. Too big without it:
  fails at once, as today

## The picture is not trusted

pdfkit unpacks a PNG with no limit: 292 KB took the process to 688 MB (learning, #794). So the pdf adapter
checks first: kind by its first bytes, one size header, 1 to 4 million pixels, at most 16,002,000 bytes unpacked (2000 x 2000 with transparency, 8 bits),
no JPG part that pdfkit takes for the size header, and for a PNG a trial unpack
(`node:zlib`, async) capped at the bytes its size allows. Then pdfkit draws it; if it throws, the PDF is
built again without the logo. Measured with pdfkit 0.21.0: a 2000 x 2000 PNG with transparency takes about
0.1 s and 50 MB more memory.

## Decisions (autopilot, small and reversible)

- Place, box and limits above; a removed logo is left out
- No try again for the logo. The older plan let tries 1 and 2 fail first, before B722 made that needless

## Standards the change touches in words

ADR 0015 and `database/rls.md` say "current logo", "only signs links" and "only the `/logo/{token}`
route": the build corrects them.
