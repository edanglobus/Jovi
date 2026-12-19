# Standards for B238

- `database/*`: definer functions, `search_path = ''`, a cross-module door granted to no one
- `database/money-and-time.md`: integer cents; months in the business time zone (unchanged)
- `global/encapsulation.md`: analytics reads jobs only through `jobs.*` functions
- `testing/tdd.md`: Given/When/Then names, one pgTAP assertion per acceptance line
