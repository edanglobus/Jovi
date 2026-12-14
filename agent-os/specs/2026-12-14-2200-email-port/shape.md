# Shape: Email port and config (B123, F6, ADR 0020)

## Scope

The plumbing every later email item uses (receipt B126, review request B127, on the way B128,
login codes B132): one email port in `apps/api/src/integrations/email/` with a fake and a Resend
adapter, and three env vars checked at startup. Product spec "Integration rule" (customer email
is the one V0 exception) and ADR 0020 points 2 and 3. No route, no contract, no table, and no
business code calls it yet.

No Resend account or key exists (B129, blocked on Edan). The adapter is code plus tests with a
fake `fetch` only; nothing calls the real Resend API. The fake stays the default everywhere,
deployed environments included, until B129 sets `EMAIL_PROVIDER=resend`.

## Files

| File                               | What                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| `integrations/email/port.ts`       | `EmailMessage`, `EmailSendResult`, `EmailSender`, `EmailSendFailed`           |
| `integrations/email/fake.ts`       | `createFakeEmailSender()`: keeps messages in `sent`, ids `fake-1`...          |
| `integrations/email/resend.ts`     | `createResendEmailSender({ apiKey, from, fetch })`                            |
| `integrations/email/index.ts`      | `createEmailSender(config, deps?: { fetch })` picks by `EMAIL_PROVIDER`       |
| `integrations/email/email.test.ts` | fake, adapter (fake fetch) and picker tests                                   |
| `platform/config.ts`               | three vars, resend cross-check, `configSummary.email`                         |
| `.env.example`                     | three names, safe local values (`fake`, empty, empty)                         |
| `infra/terraform/stack`, `envs`    | `EMAIL_PROVIDER`, `EMAIL_FROM` env; `EMAIL_API_KEY` commented in `secret_env` |

Only `resend.ts` and `index.ts` say "Resend" (standards/api/integrations.md).

## The port (our words)

```ts
interface EmailMessage {
  to: string; // one address
  subject: string;
  text: string; // plain text, always
  html?: string;
  senderName?: string; // shown name, e.g. the business name; the address stays EMAIL_FROM's
  replyTo?: string; // e.g. the business email (ADR 0020 point 4)
  unsubscribeUrl?: string; // one-click unsubscribe headers (CAN-SPAM; the link itself is B125)
  idempotencyKey?: string; // a retry with the same key sends once
}
interface EmailSendResult {
  providerMessageId: string;
}
interface EmailSender {
  send(message: EmailMessage): Promise<EmailSendResult>;
}
```

A failed send throws `EmailSendFailed` (an `Error` subclass) with `reason` and `status`:

- `rejected`: the provider refused this message (400, 422). Do not retry as is
- `not_allowed`: our key or sender domain is wrong (401, 403). Config problem, alert
- `unavailable`: try later (429, other 5xx and 4xx, network error, 10 s timeout, answer
  without an id)

Its message is `Email provider answered <status>` (or `Email provider call failed` with no
status). It never holds the key, an address, the subject or the provider's answer body (they
may carry personal data), and does not keep the fetch error as `cause`.

## Resend adapter

`POST https://api.resend.com/emails`, `Authorization: Bearer <EMAIL_API_KEY>`, JSON
`{ from, to: [to], subject, text, html?, reply_to?, headers? }`; answer `{ id }`.

- `from`: `EMAIL_FROM` as is; with `senderName`, `"<name>" <address of EMAIL_FROM>`. The name
  loses control characters, line and paragraph separators, `"`, `<`, `>` and `\` first (no
  header injection)
- Before any send, both adapters call `checkMessage` (port): `replyTo` must be a plain email,
  `unsubscribeUrl` an https URL with no whitespace or `<>`; else `EmailSendFailed("rejected")`.
  The fake keeps a `structuredClone` of each message
- `unsubscribeUrl`: body `headers` `List-Unsubscribe: <url>` and
  `List-Unsubscribe-Post: List-Unsubscribe=One-Click`
- `idempotencyKey`: request header `Idempotency-Key`
- `fetch` is injected (tests pass a fake; `index.ts` passes `globalThis.fetch` by default)

## Config (fail fast, same names everywhere)

| Name             | Schema                                                 | Local  | Deployed                     |
| ---------------- | ------------------------------------------------------ | ------ | ---------------------------- |
| `EMAIL_PROVIDER` | `fake` or `resend`, default `fake`                     | `fake` | Terraform, `fake` until B129 |
| `EMAIL_API_KEY`  | optional, starts with `re_`                            | empty  | Secret Manager (B129)        |
| `EMAIL_FROM`     | optional, `a@b.c` or `Name <a@b.c>` (no CR/LF in name) | empty  | Terraform env (B129)         |

With `EMAIL_PROVIDER=resend`, `EMAIL_API_KEY` and `EMAIL_FROM` are required: `loadConfig` throws
naming the missing ones (never values). The cross-check is a `superRefine` on top of the object
schema, so `apiConfigKeys` still reads `.shape`. `configSummary` gains `email: <provider>`.

## Decisions (autopilot, small and reversible)

- Name `EmailSender` (like `PushSender`), not `EmailProvider`: it only sends
- Not wired into `server.ts` or `createApp` yet: no caller until B126 or B132. Config still
  fails fast at startup because `loadConfig` runs there
- One recipient per message: every V0 email goes to one customer or one user
- Key prefix check `re_`: a pasted wrong key fails at startup, not at the first send

## Out of scope

- Who sends what and when (B124 to B128, B132), templates and footer text (B125, B126)
- Unsubscribe link, token and suppression list (B125); consent field (B124)
- Resend account, domain, DNS, real key, Secret Manager values (B129, Edan)
- Webhooks (bounces, complaints), retries or an outbox: later items
- SMS changes (B30, V1)
