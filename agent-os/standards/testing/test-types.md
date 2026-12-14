# Test Types

| Type   | What                                                 | Where                                       | Speed |
| ------ | ---------------------------------------------------- | ------------------------------------------- | ----- |
| Unit   | Pure rules (split, status machine, money)            | next to code, `*.test.ts`                   | ms    |
| Module | Service with fakes for repo and ports                | module folder                               | ms    |
| DOM    | Web focus, keyboard, real DOM (happy-dom)            | next to code, `*.dom.test.tsx` (`apps/web`) | ms    |
| HTTP   | Route through `createApp().request()`                | module folder                               | ms    |
| DB     | Migrations, RLS policies, triggers on local Supabase | `supabase/tests` (pgTAP)                    | s     |
| E2E    | Main flows on the app (later, Maestro)               | `apps/mobile/e2e`                           | min   |

- Test behavior through the public door, not internals
- Name tests as sentences: `it("gives parts cost back to the tech who paid")`
- Arrange, act, assert, with a blank line between
- No real network, no real vendors. Use the fakes
- Coverage floor is set in each `vitest.config.ts`. Money and permission code: 100% of branches
