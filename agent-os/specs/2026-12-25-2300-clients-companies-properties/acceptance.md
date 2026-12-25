# Acceptance: clients with a company and properties

## API and database

- [x] Given an edit with a company or properties, then only what was sent changes; blank clears the company; the list of properties is replaced as a whole
- [x] Given more than 100 properties, or one with no address, then it is refused
- [x] Given a search with part of the company, or of a property's name or address, then the customer is found
- [x] Given a customer with a company and no name, then the company is their name on jobs
- [x] Given a customer is erased, then the company and the properties are gone, also after a restore
- [x] Given an edit, then the audit log says which fields changed and not what they say

## Web and phone

- [x] Given Edit on a customer, then name, company, phone, email, address and properties can be changed; only what changed is sent
- [x] Given no `customer.edit`, then there is no Edit
- [x] Given a property with a name and no address, then nothing is sent and its address says so
- [x] Given the phone of another customer, then Phone says so and what was typed stays
- [x] Given a save fails or has no clear answer, then the form says so and it can be sent again
- [x] Given a customer with a company, an email or properties, then their page shows them
- [x] Given New job for a known customer, then their properties can be picked under Address
