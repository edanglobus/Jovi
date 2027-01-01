# Job sources, tips, customer places and codes (approved 2027-01-01)

Thirteen pictures, each before and after. They add to the look in `../README.md` and use its rules. Names, numbers and codes are made up.
Rows B981 to B990 in `agent-os/product/backlog.md`. Build after the new look is released (B920), each group with its own spec.

| Picture                         | Shows                                                                     |
| ------------------------------- | ------------------------------------------------------------------------- |
| `01-new-job-sources.webp`       | New job: the business's own sources, and "+ Add"                          |
| `02-insights-sources.webp`      | Phone Insights: what each source leaves after ads, and what a source cost |
| `03-web-sources.webp`           | The same on the web                                                       |
| `04-tip-when-closing.webp`      | A tech closes a job with a tip                                            |
| `05-tech-tips.webp`             | The tech sees the tip when the job is closed and in My month              |
| `06-receipt-and-setting.webp`   | The tip on the receipt, and who keeps a tip                               |
| `07-web-mark-paid-tip.webp`     | Web, How did they pay: a tip for a tech, and on the owner's own job       |
| `08-customer-codes.webp`        | A customer with many businesses and properties; the codes of one of them  |
| `09-tech-codes.webp`            | The tech's job page: the gate code and a locked code                      |
| `10-web-customer.webp`          | The customer on the web                                                   |
| `11-add-business-property.webp` | Edit customer: add a business or property                                 |
| `12-invoice-to-business.webp`   | An invoice to the customer or to one of their businesses                  |
| `13-owned-by-you.webp`          | An owner closes their own job, with a tip                                 |

## Rules

- **Sources**: each business has its own list. A source is Ads, Sends you jobs or Other. It can be hidden, never deleted, so old jobs keep
  theirs. "Repeat" becomes "Came back" and is picked by itself for a customer the business already had
- **What a source cost**: one amount per source and month, seen only by owners. Left for you is what the owner kept, after techs' pay and parts,
  minus ads. A job counts in the month it was closed. An ads source with no cost that month says "Add cost", never $0. When Expenses is built
  (B974) an ad cost is the same record there
- **Tips** are outside the price, the tax and the split. The tech keeps all of it unless the owner changes that. Cash: the tech already has it, and
  what is for the business stays the same. Money that reached the business: the tip is added to what it owes the tech. A tip is its own
  ledger line, and a fix is a new line
- **One type of customer** (Edan: "Just make one type of customer, that can hold businesses and properties"). One list, Businesses and
  properties, as many as they like. A place has a name and an address, and only if needed who you talk to and an email for invoices. Empty
  means the customer's own
- The list extends `properties` of a customer (B620), nothing beside it. The Company field goes away: a company already typed becomes a place with
  the customer's address. The customer's own address counts as a place too, and with only that one its codes show on the customer's page
- **New job does not change** for any of this (Edan: "the job is above all"). Its address choice already lists the customer's places
- **An invoice** goes to the customer or to one of their places. The job's place is picked already, and the question comes only when there is a choice
- **The gate code** is open to the tech on the job, from Accepted until it is closed
- **Locked codes** are encrypted and start with "Only you". Show asks for a face or passcode, on the web for the password. They hide after
  30 seconds and every opening is written down. They are never in lists, search, messages, receipts, exports or logs. A tech
  who may not open a code does not learn that it exists. Erasing the customer erases them
- **An owner's own job** has no share and no "you keep" line, and nobody owes anything. Where a tech's name would be it says "Owned by you".
  The receipt still gives the customer the name of who came

Codes need a security review, tips a money review.
