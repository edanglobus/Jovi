# Errors

- Expected failures are results, not throws: `{ ok: false, error: "job_already_closed" }`
- Throw only for bugs and broken infra. Let the HTTP layer turn them into 500 + Sentry
- Error codes are snake_case strings, listed next to the function that returns them
- HTTP errors: `{ error: { code, message } }`. Never leak stack traces or SQL to the client
- Log the full error server-side with `businessId` and request id
