# Standards: B58

- `global/errors.md`: error kinds and codes; 5xx hides messages, 4xx is the caller's fault
- `testing/tdd.md`: one test per acceptance line, same words
- `api/http-contract.md`: `permission_denied` is a common error code already in the contract
- `security/`: never show a database message to the caller
