# Shape: clients with a company and properties (B620)

Edan's QA pass of 2026-12-25 (issue #914), point 1: edit clients that are already there, add a company name,
and keep several properties under one client, e.g. a property management company. Web and phone.

- **Company**: one optional line on the customer. The list says "Sarah Miller · Miller Homes". With no name, the
  company names them on jobs, invoices, estimates and exports. The estimate email and the
  receipt shorten a person's name, so with only a company they go without one ("Hi,")
- **Properties**: a list on the customer, each with an optional name ("Oak building") and an address, 100 at most.
  A column (`properties jsonb`) and not a table: they are read and saved as one with the customer, and no job
  points at one. A job keeps its own address, so a changed property never changes a past job
- **Edit**: the web gets the form the phone has (B507): Edit in the customer's panel, back to the customer after.
  Only what changed is sent; the rules are one file for both apps, `packages/shared/src/customer-edit.ts`
- **New job**: a known customer's properties show under Address, 5 at most; typing narrows them by name or
  address. A picked one fills the address
- **Search** finds a customer by company and by the address or name of a property
- **Erase** clears both, and the audit log keeps neither (they are personal data)
- The address fields of the web form get the suggestions of New job (`AddressField`, moved down to `features/ui`).
  The phone form keeps plain fields: its New job sheet has the suggestions, and the phone app has little room left

## Out of scope

Billing an invoice to the company, linking a job to a property (its history per building), and adding a client
without a job. All three are in the recommendations of the QA pass.
