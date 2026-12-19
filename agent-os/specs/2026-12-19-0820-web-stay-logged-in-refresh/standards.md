# Standards for B277

- `web/app.md`: session rules of the owner web, feature behind `index.ts`
- `global/encapsulation.md`: supabase-js only in `supabase-auth-client.ts`
- `security/secrets.md`: the refresh token never in tab or local storage with the box ticked
- `testing/*`: Given/When/Then names, real supabase-js adapter on a stubbed fetch, fake clock
