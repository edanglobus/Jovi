# Integrations (Ports and Adapters)

- Folder per kind: `integrations/sms/` with `port.ts`, `<vendor>.ts`, `fake.ts`, `index.ts`
- Business code knows only the port interface
- `index.ts` picks the adapter from config. Nowhere else knows the vendor name
- Every port has a fake for tests and local dev. Default in dev is `fake`
- Webhooks enter at one route, `/webhooks/:provider`, verify the signature, then become events
- Use the `new-integration` skill
