# Invoice PDF name (B568)

Backlog: B568, from the review of #842. The link of `getInvoicePdf` has no file name, so the browser
shows the PDF in a tab. With a name in the link, Download saves `Invoice 1042.pdf`.

## How it works

1. `InvoicesRepo.pdf` answers the invoice's `number` next to `bucket` and `path`
2. `pdfLink` makes the name with a small plain function in `application/invoice-file.ts` and gives it
   to `InvoiceLinkSigner.read`
3. `FileStorage.signRead` takes an optional `downloadName`. The Supabase adapter adds
   `&download=<encoded name>` to the signed url; the fake does the same and keeps the name in `calls`

Supabase: `storage-js` 2.120.0 (`createSignedUrl`) sends only `expiresIn` (and `transform`,
`versionId`) to `/object/sign` and adds `download` to the url after the answer. So the name is
**not** part of the signature: the sign request stays as it is, and someone who holds the link can
change the name, but not the file or the end time. We encode with `encodeURIComponent` (a space is
`%20`).

## Contract

`GET /v1/invoices/{invoiceId}/pdf`: no change to path, access (`job.close`), input, answer
(`url`, `expiresAt`) or errors. Only the url's query gains `download`. No `openapi.yaml` change.

## Name rules

- `Invoice <number>.pdf`. The number is a whole number from our database, so no path, quote, line
  break or customer text can get in. No business or customer name: links should not carry them
- A draft has a number but no PDF: it stays 409 `invoice_draft`, and no name is made
- Estimates have no PDF in the API, so there is no estimate name

## Autopilot defaults (small, easy to change)

- Every version of an invoice has the same name, as they share the number. The browser adds `(1)`
- English "Invoice" for everyone, like the PDF itself
- The email's attachment stays `invoice-1042.pdf`
- No migration: the repo reads the number with `documents.invoice` in the same statement as
  `documents.invoice_pdf`. `invoice_pdf` still decides who gets the file; its rule is the stricter one

## Who else signs with this port

Files (job photos, receipts) and analytics (exports) call `signRead` with no name: their urls do not
change. The logo reader is another port and does not change.

## Who opens the link

- Web: `use-invoice-actions.ts` calls `downloadLink(..., { newTab: true })`. It needs no change: the
  new tab starts the download. Keep `newTab`: if Storage answers an error, the app stays open
- Phone: no screen calls `getInvoicePdf` yet

## Standards

`global/naming.md`, `api/http-contract.md`, `testing/tdd.md`; vendors only behind ports (`AGENTS.md`).
