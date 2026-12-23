# Shape: the phone loads only Supabase's auth client [B530]

Backlog row B530, from spec `2026-12-23-0851-phone-app-size` (#792, "Not now"). The phone uses
supabase-js only to log in, but its door loads all of it. We load `@supabase/auth-js`, the package
supabase-js itself uses for `auth`. Nobody is logged out and nothing looks different.

## Proof (2026-12-23, commit 3968670d, a throwaway copy of the change)

`expo export --clear --source-maps`, JS bundle in bytes; the assets do not change:

|              | iOS       | Android   |
| ------------ | --------- | --------- |
| Now          | 4,961,992 | 4,966,212 |
| Auth only    | 4,715,380 | 4,719,612 |
| Saved        | 246,612   | 246,600   |
| Left (limit) | 0.37 MB   | 0.37 MB   |

- **What the phone uses**: `supabase.auth` only, in one file, `features/auth/supabase-auth-client.ts`.
  No `from`, `rpc`, `storage`, `channel` or `functions` anywhere in the phone, `@jovi/ui` or
  `@jovi/shared`. After the change the source map holds only `@supabase/auth-js`
- **Same version**: supabase-js 2.120.0 pins auth-js 2.120.0 exactly, and that copy is in the phone's
  bundle today
- **Same behavior**: the old client and the new one ran side by side on the phone's own chunked
  storage with a fake server: ask for a code, type it, adopt a session, refresh, log out. Every
  request (address, method, headers, body) and every saved key and value was equal, for 4 kinds of
  address. A session saved by the old client opened in the new one, and an expired one refreshed

## What supabase-js adds around auth, and what we keep

| Part           | supabase-js today                                                 | We do                                          |
| -------------- | ----------------------------------------------------------------- | ---------------------------------------------- |
| Saved name     | `sb-<first part of the host>-auth-token`                          | the same, or everyone is logged out            |
| Address        | trimmed, ends with `/`, then `auth/v1`                            | the same                                       |
| Headers        | `Authorization: Bearer <key>`, `apikey`                           | the same                                       |
| Client header  | `X-Client-Info: supabase-js/<version>; framework=react-native`    | the same text                                  |
| Options        | implicit flow; storage, refresh, persist and URL options are ours | passed as today; auth-js has the same defaults |
| Extra listener | tells Realtime the new token                                      | dropped: the phone has no Realtime             |
| Key check      | a console warning for an unknown `sb_` key                        | dropped: it never blocked anything             |

auth-js alone would save under `supabase.auth.token`: that is the trap, so `storageKey` is always given.

## The change

1. `supabase-auth-client.ts`: `new AuthClient({...})` from `@supabase/auth-js` in place of
   `createClient`. What the file gives the app (`createSupabaseAuthClient`) stays the same
2. `apps/mobile/package.json`: `@supabase/auth-js` `^2.120.0` is a dependency; `@supabase/supabase-js`
   moves to `devDependencies`, only for the test that compares the two. Lockfile through `pnpm install`,
   no new version of anything
3. `scripts/phone-size-cuts.test.mjs`: two new checks, below
4. `ios-android-only.test.ts` finds the storage option by `auth: {`. Its pattern follows the new
   code and stays as strict
5. `apps/mobile/AGENTS.md`: one line, the phone imports auth-js, never supabase-js
6. `.github/dependabot.yml`: a `supabase` group, first in the list, so one PR moves both packages

Built and measured again: iOS 4,715,288 (246,704 less), Android 4,719,520 (246,692 less).

## The zod check

The cut in `metro.config.js` waits for the exact name `../locales/index.js`. The test asks for that
name itself, so if zod renames it, the test passes and 200 KB come back. The test now reads the
import from zod's own files (3 today: `v4/classic/external.js`, `v4/mini/external.js`,
`v4/core/index.js`) and asks Metro's config for what it finds.

## Decisions

- **auth-js itself, not a Metro trick** that empties the other parts: supabase-js builds them all at
  start, so an empty part would crash or need fakes
- **`X-Client-Info` stays the same text**, so Supabase's logs show no new kind of client. The version
  comes from `@supabase/auth-js/dist/main/lib/version`, not typed by hand (the packages share one
  number). It is an inner file: the comparing test fails if it moves
- **One auth-js version for phone and web**: a test fails when they differ, so an update moves both
- **`maxBytes` stays 5,400,000**: the row wants room for the next screens
- **The web keeps supabase-js**: it uses Realtime (`live-jobs`)

## Going back

Both clients save the same keys and values, so undoing the update logs nobody out either. The third
acceptance line proves it.

No route, table, screen or word changes.
