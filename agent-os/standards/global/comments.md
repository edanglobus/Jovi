# Comments

- Short. One line when you can. Say **why**, not what the code does
- Every module `index.ts` starts with one line: what the module owns
- Exported functions with a business rule get a one-line `/** ... */`
- No commented-out code. Git remembers
- No TODO without a reason: `// TODO(F6): switch to Twilio after A2P approval`
- Plain words. Write for a tired developer at 2am

```ts
// Parts go back to whoever paid for them, before the split.
const net = totalCents - partsCents;
```
