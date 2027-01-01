# First steps ask for the business's address (B994)

A new business sends no customer emails until it has an address, and only the address page said so.
Asked for in this release by the project's coordinator on 2027-01-01, after the QA of the new look.

- One more step, second in the list, so it is there before the first job is closed
- Done is read from the data: the business has an address
- Older phone apps refuse a step they don't know, so the apps ask for it: `steps=with_address`
- A hidden card stays hidden. A card with all else done comes back until the address is in
