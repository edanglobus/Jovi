# Acceptance

## Slice 1, words (B1007)

- Given the close form on the phone or the web, when a part is added, then its price field is called "Cost of one"
- Given that field, then under it stands "What was paid for it. The customer doesn't see this."
- Given an estimate or invoice line, then its price is still called "Price for one"

## The receipt doesn't say who did the job (B1012)

- Given a receipt link, when the customer opens it, then the page has no "Done by" and no tech's name
- Given the "on the way" email and the review request, then they still say the tech's first name

## Slice 2, the numbers of every example

A $135.00 lockout with a $49.00 service fee and a $75.00 deadbolt that cost $40.00, paid by Mike (35%): $259.00, tax 6.63%
$17.17, total $276.17. Mike gets $76.65 and his $40.00 back, $116.65. The business gets $142.35 and the tax.

## Closing in the API (B1008)

- Given that close, then the shares, the ledger move and the tax are the same as a $259.00 close with a $40.00 part
- Given that close, then its answer has `customerLines`: job $135.00, fee $49.00, deadbolt $75.00, and the part still says
  its $40.00 cost to the people of the business
- Given a part with no customer price, then it is in no customer line and the job's own line has it inside
- Given no fee and no customer price, then `customerLines` is null and every answer is as before
- Given a fee and customer prices above the amount, then 409 `lines_above_amount` and nothing is saved, the key too
- Given not paid with a fee or a customer price and no amount, then the same 409
- Given a fee or a customer price of 0 or below, then 400
- Given a not paid close with lines, when it is marked paid, then the lines are kept and the split is as before
- Given a mark paid or a corrected amount lower than the fee and parts, then `customerLines` is null; raised again: back
- Given a closed job, when its fee is changed in the database by hand, then it is refused like the rest of its money
- Given the owner opens the money of a closed job, then they get the same lines, each part with its cost and who paid, and
  how much more the parts sold for than they cost ($35.00)

## What the customer gets (B1009)

- Given the receipt page, then: job $135.00, Service fee $49.00, Deadbolt $75.00, tax, total. The same in its email
- Given 2 of a part, then its line says "Deadbolt x2" with the price of both
- Given a close with no lines, then page, email and invoice are as before
- Given a new invoice of that job, then its lines are the job, "Service fee" and the part, also over an approved estimate
- Given what the database gives the receipt page, its email and the invoice, then no cost and no payer is in it, with any close

## Phone and web (B1010, B1011)

- Given the close form, then it has Service fee next to Price, empty, for an owner and a tech
- Given a part, then it asks the cost of one and "Lucy pays for one", the second may stay empty
- Given a fee or a customer price, then "Lucy pays" says each line, the tax and the total, and what you keep is apart from it
- Given the price is $135.00, then the amount sent is $259.00
- Given not paid, a fee or a customer price, and no price of the job, then it asks for the price before it can close
- Given a close with no fee and no customer price, then the body is the same as before
- Given a closed job, then the owner sees the customer's lines first, then the costs going back, the shares and the note
  "sold for $35 more than it cost"
- Given not paid, a fee and no price, then the form doesn't say that the price can come later
- Given a job closed as not paid on the web, when it is marked paid, then "Job closed, not paid" goes
