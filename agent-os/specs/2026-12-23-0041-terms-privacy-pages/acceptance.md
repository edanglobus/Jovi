# Acceptance: Terms of Service and Privacy Policy pages (B325)

Each line becomes one test with the same words. "Both pages" are `/terms` and `/privacy`. Words: `text.md`. Rules: `shape.md`.

## The pages

- [x] Given no one is logged in, when `/privacy` or `/terms` opens, then the page shows with no sidebar and no log in, and nothing is asked of the API
- [x] Given both pages, then each has one h1, "Last updated: December 23, 2026" and every section of its text as an h2, and the browser tab names the page
- [x] Given either page, then its foot links to the other one
- [x] Given the web's first load, then no text of the two pages is in it: each page loads on its own
- [x] Given the API serves the web, when `/terms` or `/privacy` is asked for with no session, then it answers 200 with the web page

## The words

- [x] Given both pages, then the product's name comes from `PRODUCT_NAME`, and no text says "Jovi", names a trade or holds an unfilled `{...}`
- [x] Given `LEGAL_DETAILS` is all null, then neither page shows a company, a postal address, a "Law" section, an empty line or a placeholder
- [x] Given a company name, a postal address and a state are set, then both pages name the company and show the address in Contact, and Terms has the Law section
- [x] Given a postal address with no company name, then the address does not show
- [x] Given a support address in the config, then Contact on both pages is a `mailto:` link to it; without one, it says to use Send feedback in Help
- [x] Given every vendor adapter in `apps/api/src/integrations`, then the Privacy Policy names its company; a new adapter fails until the text names it
- [x] Given the backup days in Terraform, then the 90 days and 7 years in the Privacy Policy hold: `daily`, `release` and `keep_gone_files_days` plus 7 days are at most 90, and `monthly` is 7 years

## Links

- [x] Given `LEGAL_PAGES`, then `areLive` is on, and `legalUrls` gives both urls on an address, with or without a slash at its end; null with no address or not live
- [x] Given web Settings > Help and the phone's Help, then the Terms and Privacy rows show with no mock of the switch
- [x] Given the web's log in, create account and reset pages, then "Privacy" and "Terms" at the bottom open the pages in a new tab
- [x] Given web create account, then the line that you agree to the Terms of Service and Privacy Policy shows under the button, with both links, and typed text stays when one is pressed
- [x] Given phone Welcome and create account, then the agree sentence shows with a Terms and a Privacy link that open the pages on the API's address
- [x] Given the phone can't open the browser, when a link is tapped, then a line says so and names the address
- [x] Given the pages are not live or the phone has no API address, then no sentence and no link shows

## Emails

- [x] Given a customer email (on the way, receipt, invoice, review request), then its text and html footers have the Privacy link after the business's address, and the Unsubscribe link stays last
- [x] Given an invite email, then its text and html end with links to Terms and Privacy
- [x] Given no public address or the pages are not live, then both emails are sent with no Terms or Privacy link

## Permissions

- [x] Given an owner, a tech with no owner business, or a person with no business yet is logged in, when they open `/terms` or `/privacy`, then the page shows, not the app, setup or "use the phone app"
- [x] Given the session is still loading, then the page shows at once

No business data is read, so there is no business A vs B case.

## Looks

- [x] Given a 390 px window, then nothing is cut off or scrolls sideways; given a wide one, then lines stay in a column of 680 px at most

## Out of scope

- A button to erase a customer, and an end date for a closed business's data (B387)
- The rest of B493. Links on the receipt and unsubscribe pages. A tick box or a record of who agreed. Other languages
