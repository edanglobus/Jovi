# Shape: a service fee, and two prices for a part (B1007 to B1011)

Edan, 2027-01-02: "add also the ability to charge on service fee in the job summary", and for parts: "the tech probably
will say to the customer higher price from what he paid originally so we cant send the receipt to the customer with the
real price or the opposite to send not good closing to the owner".

## Today

- The customer never sees a part's cost: receipt, its email and the invoice draft say one line with the whole price
- A part has one field, "Price for one". It means the cost, but it doesn't say so. A tech who types the customer's price
  there gets too much back, and the owner reads a wrong cost

## Slice 1, words only (B1007), before the rest

The field says it is the cost, and that the customer doesn't see it. Same numbers, same API.

## The receipt without "Done by" (B1012)

Edan, 2027-01-02: "Can we just remove the Done by who from what the customer will see?" The receipt page was the only place
with it: the receipt email and the invoice name no tech.

## Slice 2 (B1008 to B1011)

Pictures: project files `jovi/service-fee-0102`. Decided by Edan: a part's cost goes back to whoever paid for it, and what
it sold for above that is split like the rest of the job. The service fee is split like the rest too (our choice, told to
Edan 2027-01-02, can change). Edan's "do you also update the tech app?" and "And owners" are the yes to build it for both.

- A close takes a `serviceFeeCents` and, per part, a `customerCents` for the line. Both optional
- `amountCents` stays everything the customer pays before tax, so the split, ledger, analytics, job lists and older phones
  don't change. The job's own line is what is left: amount less fee less the parts' customer prices. Below zero is refused
- A part without a customer price is inside the price, as every part is today. It is on no customer document
- Receipt page, receipt email and invoice draft: job line, service fee, parts at the customer's price, tax, total. The
  database functions behind them never return a cost or who paid
- The owner and the tech see two groups: what the customer paid, then cost back and split
- A corrected amount changes the job's own line. Lower than the fee and parts together: customer documents say one line
- Not in this spec: a usual fee in Settings, a fee on New job or the job link's close page, parts from stock (B973), a fee column in the exports
