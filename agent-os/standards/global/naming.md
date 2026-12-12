# Naming

Simple English words, from the glossary (`agent-os/product/glossary.md`). One word per idea.

| What                | Rule                                        | Example                                                                       |
| ------------------- | ------------------------------------------- | ----------------------------------------------------------------------------- |
| Files               | kebab-case (Biome enforces)                 | `job-status.ts`, `split-rule.ts`                                              |
| React components    | PascalCase file and name, Figma name for UI | `StatusBadge.tsx`                                                             |
| Module files        | `<layer>/<thing>.ts`, verbs for use cases   | `domain/split.ts`, `application/close-job.ts`, `adapters/http/jobs.routes.ts` |
| Tests               | same name + `.test`                         | `jobs.rules.test.ts`                                                          |
| Functions           | verb first                                  | `createJob`, `sendOffer`, `getBalance`                                        |
| Factories           | `create<Thing>`                             | `createLedgerService`                                                         |
| Booleans            | `is`, `has`, `can`                          | `isActive`, `hasParts`                                                        |
| Types, interfaces   | PascalCase, no `I` prefix                   | `JobOffer`, `SmsProvider`                                                     |
| Constants           | UPPER_SNAKE for fixed values                | `OFFER_TIMEOUT_SECONDS`                                                       |
| Money / time fields | end in `Cents` / `At` (UTC ISO)             | `partsCents`, `closedAt`                                                      |
| Events              | PastTense PascalCase                        | `JobClosed`                                                                   |
| Permissions         | `<thing>.<action>`                          | `job.close`, `ledger.read`                                                    |
| Error codes         | snake_case                                  | `job_already_closed`                                                          |
| Env vars            | UPPER_SNAKE, vendor-free where possible     | `SMS_PROVIDER`                                                                |
| DB tables / columns | snake_case, plural tables                   | `job_offers.business_id`                                                      |
| Branches            | `<type>/<short-name>` (hooks + CI enforce)  | `feat/close-job`                                                              |

- No abbreviations except `id`, `url`, `sms`, `api`, `db`
- Name by what it means to the business, not how it works: `unpaidJobs`, not `filteredList`
