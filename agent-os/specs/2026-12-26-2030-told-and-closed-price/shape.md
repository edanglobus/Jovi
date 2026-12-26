# Shape: a closed job shows the price told and the closing price (B795)

Edan, 2026-12-26, asked if the price told on the phone can differ from the closing price (it can), and
said yes to showing both, like "Told $150, closed at $220", so the owner notices a big difference.

Both prices are saved already and `getJobDetail` answers the told one on a done job too. So this is
words only: no route, table or money rule changes, and the split keeps using the closing price.

## Decisions

- **Where**: the Money card of a done job, under the amount, on the web's job panel and the phone's Past job
- **When**: a price was told and it is not the closing price. No limit for "big": the owner judges
- **Before tax, both**: the told price never has tax. With a tax on the job the line ends in ", before
  tax", as the amount above it has the tax in it
  - Not so for a job closed before B718 with an approved estimate that had tax: its told price is the
    total. Rare, and left as it is
- **The closing price is the saved one**: after a correction the line has the corrected amount
- **The told price is the job's last one**: an edited price or an approved estimate replaces it, as
  that is what the customer agreed to
- **Only who sees every job**: both pages read the job with `job.view_all`. A tech's pages don't change
- The rule and the amounts are in `@jovi/shared` (`told-price.ts`), the words in each app
- One line in a card that is already designed, so no new screen in Figma
