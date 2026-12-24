# Standards for B572 and B573

- `mobile/features.md`, `apps/mobile/AGENTS.md`: plain functions for the rules, `deviceStorage` for personal data
- `global/logging.md`, `global/errors.md`: no customer data in a log, errors in words by code
- `global/constants-and-text.md`: texts through `t()`, `MAX_BROKEN` named
- `global/reuse.md`: `doneCloseBody` and `donePreviewBody` of `@jovi/shared` already take `techId`
- `api/http-contract.md`: same key and body on a retry, what `idempotency_key_reused` means
- `testing/tdd.md`, `testing/test-types.md`
