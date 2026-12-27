# Test Types

| Type   | What                                                                   | Where                                       | Speed |
| ------ | ---------------------------------------------------------------------- | ------------------------------------------- | ----- |
| Unit   | Pure rules (split, status machine, money)                              | next to code, `*.test.ts`                   | ms    |
| Module | Service with fakes for repo and ports                                  | module folder                               | ms    |
| DOM    | Web focus, keyboard, real DOM (happy-dom)                              | next to code, `*.dom.test.tsx` (`apps/web`) | ms    |
| HTTP   | Route through `createApp().request()`                                  | module folder                               | ms    |
| DB     | Migrations, RLS policies, triggers on local Supabase                   | `supabase/tests` (pgTAP)                    | s     |
| DB API | Route on a real Postgres as a login copy of `jovi_api` (`startTestDb`) | next to code, `*.db.test.ts`                | s     |
| E2E    | Android app: a tech closes a job (PRs into `develop`, B392)             | `apps/mobile/e2e`, `pnpm e2e:phone`         | min   |
| Web    | Real browser: log in, create a job (PRs into `develop`, B384)          | `scripts/e2e`, `pnpm e2e:web`               | min   |

- Test behavior through the public door, not internals
- Name tests as sentences: `it("gives parts cost back to the tech who paid")`
- Arrange, act, assert, with a blank line between
- Never refuse a short number in a text that holds a random id: it fails by chance. For an error
  answer, send your own `x-request-id` and use `errorTextWithoutId` (`platform/testing`)
- No real network, no real vendors. Use the fakes
- Fake timers with a set time: `vi.useFakeTimers({ now })`, not `setSystemTime` after. A clock moved back
  makes one animation frame take up to 31 ms, so focus comes late by chance
- Coverage floor is set in each `vitest.config.ts`. Money and permission code: 100% of branches
- `*.db.test.ts` runs only with `pnpm test:db` (needs `TEST_DATABASE_URL`, a superuser url), never in `pnpm verify`. It fails without a database; never skip it
