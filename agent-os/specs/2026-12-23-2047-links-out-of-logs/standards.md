# Standards that apply

- `infra/terraform`: names, descriptions, least privilege, comments say why. `bootstrap` is applied by a person
- `global/logging`: constant event names, no personal data or token in a line
- `global/errors`: a vendor's error text never leaves the adapter
- `testing/tdd`: one test per acceptance line
