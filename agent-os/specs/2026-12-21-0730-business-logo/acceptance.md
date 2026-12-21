# Acceptance: Business logo (B148)

Source: issue #171, backlog B148, designs approved 2026-12-21 (see `shape.md`). "Logo link"
below is `PUBLIC_API_URL/logo/<token>`. Tests use the fake `LogoReader` unless a line says `off`.

## API: add and replace

- [ ] Given the owner and an 84 KB PNG, when they start a logo with a new id, then the answer is 201 with `logoId` and a PUT upload link for `logos/<business_id>/<logo_id>`, and the business's current logo is unchanged
- [ ] Given a started logo, when the owner starts the same id again, then the answer is 201 with a fresh link and there is still one pending row
- [ ] Given `mimeType` is "image/webp", "image/gif" or "application/pdf", when the owner starts a logo, then the answer is 400 `validation_failed` and no row is saved
- [ ] Given `sizeBytes` is 2,097,153, when the owner starts a logo, then the answer is 400 `validation_failed` and no row is saved; 2,097,152 is accepted
- [ ] Given the id belongs to a finished logo, or to a logo of another business or person, when the owner starts it, then the answer is 409 `logo_id_taken`
- [ ] Given the owner started 10 logos in the last hour, when they start an 11th new id, then the answer is 429 `rate_limited` with `Retry-After`; a retry of an id started in the hour still answers 201
- [ ] Given Storage is down, when the owner starts a logo, then the answer is 503 `storage_unavailable`
- [ ] Given the file is in Storage, when the owner finishes the logo, then the answer is 200 with `id`, `fileName`, `mimeType` and `sizeBytes` as Storage saved them, `addedAt` and a read link, and it is the business's logo
- [ ] Given Storage has no file for the logo, when the owner finishes it, then the answer is 409 `file_missing` and the old logo stays the business's logo
- [ ] Given a finished logo, when the owner finishes it again, then the answer is 200 with the same logo
- [ ] Given the business has logo X, when the owner finishes logo Y, then reading the logo answers Y and X's logo link answers 404
- [ ] Given the migrations ran, when the `logos` bucket is read, then it is private with a 2 MB limit and PNG and JPEG only, equal to `storageBuckets.logos`

## API: read and remove

- [ ] Given a business with no logo, when the owner reads its logo, then the answer is 200 `{ logo: null }`
- [ ] Given a business with a logo, when the owner reads it, then the answer is 200 with the logo and a read link that expires in 300 seconds
- [ ] Given Storage is down, when the owner reads a logo the business has, then the answer is 503 `storage_unavailable`
- [ ] Given a business with a logo, when the owner removes it, then the answer is 204, reading the logo answers null, and its logo link answers 404
- [ ] Given a business with no logo, when the owner removes the logo, then the answer is 204 and nothing changes
- [ ] Given the owner finishes or removes a logo, when the audit log is read, then it has one row with the business and the action, and no file name or link

## Logo link (`/logo/{token}`, no login)

- [ ] Given the business's current logo, when anyone opens its logo link, then the answer is 302 to a read link of that file that expires in 300 seconds, with `Cache-Control: private, max-age=60`, `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex`
- [ ] Given a token we did not make, a changed token, a receipt token or an unsubscribe token, when it is opened as a logo link, then the answer is 404 and no link is signed
- [ ] Given the logo was replaced or removed, or the business was removed, when its logo link is opened, then the answer is 404
- [ ] Given Storage is down, when a current logo link is opened, then the answer is 503
- [ ] Given the same logo, when its link is made twice, then both links are the same (a retried email has the same body)
- [ ] Given any logo link answer, when the logs are read, then they hold no token, logo link or signed link

## Receipt page and customer emails

- [ ] Given the business has a logo, when the customer opens the receipt page, then it shows an image with the logo link and `alt=""` in place of the initials badge, with the business name next to it
- [ ] Given the business has no logo, when the customer opens the receipt page, then it shows the initials badge as today
- [ ] Given the business has a logo and the receipt link is expired (410), when the customer opens it, then the page shows the logo image too
- [ ] Given the receipt page, when its headers are read, then the CSP allows images only from the API origin and the Storage origin and still allows no script
- [ ] Given the business has a logo, when the receipt email is sent, then its html starts with the logo image and the business name, and its text part is the same as with no logo
- [ ] Given the business has a logo, when the on-the-way email or the review request email is sent, then its html starts with the same logo image and the business name
- [ ] Given the business has no logo, when any customer email is sent, then its html is the same as today
- [ ] Given the business has a logo and the logo reader is `off`, when the receipt page shows or a customer email is sent, then they show the initials and no logo link, and the logo link answers 404

## Web: Logo card in Business details

- [ ] Given the owner opens Business details, when it loads, then the cards are Business, Logo, Settle-up day, Google, in that order, and the Logo card says "Logo" and "Shown on receipts and customer emails"
- [ ] Given the business has no logo, when the Logo card shows, then it has the drop zone with "Upload your logo" and "PNG or JPG, up to 2 MB. Square works best."
- [ ] Given the business has a logo, when the Logo card shows, then it has the image, the file name, the size ("84 KB"), Replace and Remove
- [ ] Given no logo, when the owner picks an 84 KB PNG, then the page starts the logo, PUTs the file to the upload link, finishes it, and the card shows the new logo with Replace and Remove
- [ ] Given an upload is running, when the card shows, then it says "Uploading..." and Replace and Remove are off
- [ ] Given a logo, when the owner picks a 6.4 MB PNG named bright-home-logo.png, then no request is sent, the drop zone turns red with "bright-home-logo.png is 6.4 MB. Pick a PNG or JPG under 2 MB." and the old logo stays
- [ ] Given a logo, when the owner picks logo.gif, then no request is sent, the drop zone turns red with "logo.gif is not a PNG or JPG. Pick a PNG or JPG under 2 MB." and the old logo stays
- [ ] Given the API answers 400 to the start, when the owner picks a file, then the card shows the same red state and the old logo stays
- [ ] Given the PUT or the finish fails, when the owner picks a file, then the card says "The logo did not upload. Try again." and the old logo stays
- [ ] Given a logo, when the owner clicks Replace and picks a new PNG, then the new logo shows in its place
- [ ] Given a logo, when the owner clicks Remove, then the page sends the remove and the drop zone shows again
- [ ] Given the owner added a logo, when they click Cancel or Save, then the logo stays and Save's PATCH carries no logo field

## Permissions

- [ ] Given a tech or dispatcher of business A, when they read, start, finish or remove A's logo, then they get 403 `permission_denied` and nothing changes
- [ ] Given the owner of business B, when they read, start, finish or remove business A's logo, then they get 404 `not_found`
- [ ] Given Storage RLS, when a member of business B uploads to or reads from `logos/<A's id>/...`, then Storage refuses
- [ ] Given Storage RLS, when a tech of business A or an owner with no pending row uploads to `logos/<A's id>/<id>`, then Storage refuses
- [ ] Given the database (RLS), when a member of business B or a tech of business A selects `files.business_logos` of business A, then they see no rows, and nobody can insert, update or delete rows directly

## Out of scope

- The real logo reader and switching it on: a fourth secret key use (ADR 0015) or an anon read
  policy on `logos` is Edan's choice (needs-edan). Until then app.ts wires `off`: owners manage
  logos, customers see initials
- Deleting replaced or removed logo files from Storage (nightly cleanup buckets, same question)
- A receipt PDF (none is built yet), a phone screen to add the logo, resizing or cropping, SVG
