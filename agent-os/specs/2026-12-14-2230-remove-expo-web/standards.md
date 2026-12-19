# Standards for B98

- ADR 0016: `apps/mobile` is iOS and Android only; the owner web is `apps/web`
- `mobile` AGENTS rule: personal data on the device in secure-store (chunked), never AsyncStorage
- `global/encapsulation.md`: `deviceStorage` keeps its door in `features/auth/index.ts`
- `global/naming.md`: short comments that say why; no stale "web build" notes
- `testing/*`: test next to code, Given/When/Then names, red before green
