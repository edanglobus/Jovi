---

name: new-integration
description: Use to connect a vendor (SMS, push, WhatsApp, maps, payments, LLM) behind a port with a fake.
---

# New integration

1. Folder: `apps/api/src/integrations/<kind>/` (kind = what it does, like `sms`, not the vendor)
2. `port.ts`: the interface in our words. No vendor types leak out
3. `fake.ts`: in-memory version that records calls. Used in tests and dev
4. `<vendor>.ts`: the real adapter. Read keys from `Config` only. Map vendor errors to our results
5. `index.ts`: `create<Kind>Provider(config)` picks the adapter by `config.<KIND>_PROVIDER`
6. Add the env var to `platform/config.ts` (zod) and `.env.example`. Real keys go to Secret
   Manager, never git
7. Webhooks: route `/webhooks/<vendor>`, verify the signature first, turn it into a domain event
8. Tests: contract tests that run against the fake. Vendor adapter tests mock HTTP only

Standards: @agent-os/standards/api/integrations.md @agent-os/standards/security/secrets.md
