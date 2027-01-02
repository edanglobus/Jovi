# Learnings

Short, dated lines about surprises: tool quirks, wrong assumptions, things that cost time.
Newest first. When a line proves itself twice, move it into a standard and delete it here.
Format: `- YYYY-MM-DD [area] what happened -> what to do`

## Log

- 2027-01-02 [web] (B1034) `*:before:start-4` also makes the empty `::before` of the children it was not meant for: a flex row got a
  gap at its start -> put the same `not-first:` on every class of that pseudo element
- 2027-01-02 [web] (B1036) focus on a button in a sticky head scrolled the list under it back to the top, by `scroll-padding` ->
  a negative `scroll-margin` of the same size on the button
- 2027-01-02 [mobile] (B1035) a page and the page inside it both listened to Android's back, and the outer one answered: a child's
  effect runs first -> one listener for a screen with steps, `backListeners()` in the screen tests
- 2027-01-02 [mobile] (B1001) an iPhone field showed its words cut: views are used again, and `UITextField` keeps the letter
  spacing and line height of the field before it when the new one sets none -> only `PlainInput` draws a `TextInput`
- 2027-01-02 [mobile] (B1001) the clock stayed black in Dark: built for iOS 27, `StatusBar` does nothing while
  `UIViewControllerBasedStatusBarAppearance` is off (Expo's default) -> it is on in `app.json`, the color is `statusBarStyle` of the
  root stack, and a dark page uses `LightClock` (`features/appearance`)
- 2027-01-02 [mobile] (B1001) `KeyboardAvoidingView` around a long form makes the page jump (it gets shorter, and the field goes
  behind the button) -> `FormScroll`; it also keeps one tree when the button comes later
- 2026-12-29 [mobile] A page under another in the stack stays mounted, so its `<StatusBar style="light">` made the clock
  white on the gray page over it -> show it only while `useIsFocused()` (`LightClock`)
- 2026-12-29 [mobile] (B939) the first text field in a bottom sheet had its Save under the keyboard: nothing lifts a fixed footer by itself -> a footer beside a scroll view goes in `OverKeyboard` (`BottomSheet`, `SheetPage` do it), and both busy flags of a question need `loading`, not only `disabled`
- 2026-12-29 [web] Two neighbors with the same `key` (both the business's id): React left the first one standing after it
  was hidden, and only said so in the console -> a key names the part too (`day ${id}`)
- 2026-12-28 [web] The words of the contract's docs (`summary`, `when`, `.describe`) were 20 KB of the web's first load,
  so each new route made it heavier -> the web build cuts them (`apps/web/scripts/contract-without-docs.ts`)
- 2026-12-28 [db] `assign_job` leaves an offer `accepted`, the same as the tech's own accept -> to know who took a job, read
  whose `jobs.job_events` row it is (`jobs.took_job`)
- 2026-12-28 [web] One name of a big object (`tokens.text`, `tokens.font`) brings the whole object into the first load -> a
  constant for each group, and import only that (`textTokens`, `radiusTokens` of `@jovi/tokens`)
- 2026-12-27 [mobile] `invalidateQueries()` with no filter also reads the open page's own query again. If
  that page shows "loading" on `isFetching`, it swaps out and loses its answer -> leave its key out
- 2026-12-25 [mobile] An iPhone's `formSheet` gives its page no height and stretches the ScrollView over the
  whole sheet, footer included -> a full sheet uses `fullSheetOptions`; `sheetOptions` heights have no footer
- 2026-12-23 [mobile] `gestureEnabled: false` on a `formSheet` does nothing on Android: a drag or a tap
  beside it still closes it -> a page that must not lose typed text uses `lockedSheetOptions`
- 2026-12-22 [tooling] Biome also reads the folders around the file it lints, so a test that makes and
  removes files inside the repo breaks another Biome run at the same time ("No such file or
  directory") -> lint made-up files with `scripts/lint/lint-in-copy.mjs`, never in the repo
- 2026-12-14 [auth] GoTrue phone OTP has no try cap per code: 12 wrong codes, then the right one
  still logs in. Wrong tries go app to Supabase, so the API can only count them if it owns the
  code. A Send SMS hook that refuses leaves no stored code, but refused calls still spend the
  project-wide hourly SMS cap, so any client can starve it (B43, ADR 0015)
- 2026-12-14 [auth] Admin `generate_link` needs an email on the user, works with the email
  provider off, and for an email nobody has it silently creates a stray user. A JWT the API signs
  itself (ES256) has no session row and stays valid after sessions are deleted. With
  `phone_provider_disabled` the clients cannot do phone OTP, signup or password sign-in (B43)
- 2026-12-14 [tooling] Supabase CLI 3.6 config is `config.jsonc`; it turns phone login off with no
  SMS provider enabled (local only: set dummy Twilio values). `supabase status -o env` gives
  keys. `postgres` is not a superuser there: `grant jovi_api to postgres` before `set role`.
  GoTrue never leaves `auth.users.encrypted_password` empty, even for phone-only users (B43)
- 2026-12-14 [mobile] RN `start`/`end` styles already swap sides in right-to-left, so a manual
  `scaleX: -1` on top flips them back wrong. A shape drawn from start borders needs its rotation
  mirrored instead (`IconButton` chevron). Hermes has no global `crypto.randomUUID`: pass
  `expo-crypto`'s `randomUUID` (B11 review)
- 2026-12-14 [api] `app.request(url, { body: "..." })` in Node sends no Content-Length (the body
  goes as a stream). A test of a Content-Length path must set the header itself. Hono 5
  `bodyLimit` buffers a streamed body inside the middleware, before auth and the route (B47)
- 2026-12-14 [tooling] Biome GritQL plugins: `( )` groups in a `r"..."` regex count as captures
  ("regex pattern matched 3 variables"), so write `(?:...)`; plugins don't run on `--stdin-file-path`
  and skip git-ignored files. Test a plugin by linting a short-lived file in the real folder (B54)
- 2026-12-14 [git] `pnpm format` on a file with merge conflict markers rewrites them (`> > > >`),
  so `grep '^<<<<<<<'` misses them. Resolve conflicts before formatting
- 2026-12-14 [db] `on conflict (business_id, user_id, key)` inside a PL/pgSQL function with a
  parameter named `key` fails as ambiguous. Name the unique constraint and use
  `on conflict on constraint <name>` (B16 idempotency keys)
- 2026-12-14 [db] `array_agg(format(...) order by 1)` orders by the constant 1, not the first
  column: the order is random. Order by the real expressions in pgTAP lists (B16)
- 2026-12-14 [db] pgTAP runs in one session, so it can't see a deadlock between two callers. B13
  first locked the offer row, then the job: two accepts could deadlock (40P01 = 500). Lock the
  parent row first in every function that touches it, and smoke races with two connections (B13)
- 2026-12-13 [db] Local smoke of a repo through the real driver: `localhost` asks for a password;
  connect over the socket, `postgres://$USER@/<db>?host=/var/run/postgresql` (B09)
- 2026-12-13 [agents] Marking a row `done` can shrink the Status column again, so run `pnpm format`
  on `backlog.md` after any status change, or CI `quality` fails (B08 merge)
- 2026-12-13 [db] Hashes and other bytes: send hex text and `decode($n, 'hex')` in the SQL, so the
  `postgres` driver's Buffer mapping never matters (B08 invite token hash)
- 2026-12-13 [agents] Setting a backlog row to `in progress` widens the Status column, and Biome then
  re-aligns the whole table (a 60-line diff). Expected: say so in the PR; it shrinks again at `done`
- 2026-12-13 [api] `pnpm contract` writes `openapi.yaml` unformatted; a long `summary` then fails
  `pnpm lint`. Run `pnpm format` after `pnpm contract`
- 2026-12-13 [db] The `postgres` driver sends a JS string bound to a `$n::jsonb` param as one JSON
  string ("cannot extract elements from a scalar"). Cast `$n::text::jsonb`. Fakes can't catch it:
  smoke a new SQL call once against a local Postgres
- 2026-12-13 [db] pgTAP under `set local role jovi_api` needs usage on schema `extensions`, like
  `authenticated` (grant it inside the test)
- 2026-12-13 [db] A BEFORE trigger that raises runs ahead of unique indexes, so it hides a 23505
  other tests expect. Put row checks that may overlap a unique index in an AFTER trigger
- 2026-12-13 [auth] Supabase stores `auth.users.phone` without the `+` (`15551234567`). Compare
  with `identity.e164_of_auth_phone()`, never as plain text
- 2026-12-13 [db] `x = any ((select f()))` where `f()` returns `uuid[]` is read as a subquery set
  ("operator does not exist: uuid = uuid[]"). Cast it: `any ((select f())::uuid[])`
- 2026-12-13 [db] In a `language sql` function a parameter named like a column loses to the
  column (`rp.permission_key = permission_key` is always true). Qualify it: `can.permission_key`
- 2026-12-13 [auth] Tokens issued before B34 carry `business_id`, not `businesses`: those users get
  403 `no_business` until the token refreshes (up to 1 h after deploy). Fails closed
- 2026-12-13 [db] pgTAP tests share one transaction: in the red step a `throws_ok` insert that
  wrongly succeeds keeps its row, so a later test reusing that id fails for another reason. Give
  each test its own ids
- 2026-12-13 [tooling] Pushing from a `git worktree` runs the pre-push hook with `GIT_DIR` set, so
  `scripts/deploy-plan.test.mjs` (which runs git in a temp dir) wrote commits, config and
  `core.bare = true` into the real repo. Push from the main checkout until the test clears `GIT_*`
- 2026-12-13 [money] Negating a zero share gives `-0`, and `toEqual` tells `-0` from `0`. Write
  `0 - x` for a signed cent amount (as `split.ts` does)
- 2026-12-13 [db] A `language sql` set-returning helper is inlined into the caller's query, so the
  caller's WHERE can run on rows the helper would have filtered out (a dynamic query hit
  `auth.users`). Write catalog helpers that feed dynamic SQL in PL/pgSQL
- 2026-12-13 [db] Isolation tests can pass for the wrong reason: `update t set c = c where c = $1`
  applies the read policy, so it never shows a loose write policy; `has_table_privilege` misses
  column grants (read and write); views, foreign tables and security definer functions skip RLS;
  `null is distinct from null` is false. `business_isolation.sql` checks all of these
- 2026-12-13 [db] A foreign key can hide a loose delete policy: the delete fails on the key and
  looks safe. Write-leak tests run with `session_replication_role = replica` so only policies decide
- 2026-12-12 [db] An audit trigger that stores whole rows in an append-only table keeps personal
  data forever -> personal columns are logged as "changed" via `audit.columns` (ADR 0011)
- 2026-12-13 [db] `now()` is fixed for a whole transaction, so in a pgTAP test an update keeps
  `updated_at` unchanged. Don't expect it in a changed-columns list
- 2026-12-12 [auth] jose throws the plain `JOSEError` (not a subclass) when the JWKS endpoint
  answers non-200 or non-JSON. Treat that class, `JWKSTimeout` and `JWKSInvalid` as an outage
  (503), never as a bad token, or a Supabase blip signs everyone out
- 2026-12-12 [api] zod 4 `z.uuid()` refuses ids like `00000000-...-0000000000a1` (bad version
  nibble). API tests need real-looking v4/v7 ids; pgTAP fixtures don't care
- 2026-12-12 [auth] The API accepts only ES256/RS256 Supabase tokens (JWKS). A local or hosted
  project still on the legacy HS256 secret gets 401 on every /v1 call: turn on asymmetric JWT
  signing keys in the project first
- 2026-12-12 [db] Sandboxes have no Docker daemon, and GitHub/PGXN downloads of pgTAP are blocked.
  `apt-get update && apt-get install postgresql-16-pgtap libtap-parser-sourcehandler-pgtap-perl`
  works; then run `scripts/db-test.sh`
- 2026-12-12 [db] After `set local role authenticated` in a pgTAP test, pgTAP calls fail with
  "function is(...) does not exist" unless the role has usage on schema `extensions` (Supabase
  grants it; the stub does too)
- 2026-12-12 [git] The pre-commit hook typechecks, so a red test that imports a missing export
  can't be committed alone. See it fail locally, then commit test and code in one `feat(...)`
- 2026-12-12 [github] The agent proxy refuses `POST repos/.../merges` (403). Autopilot syncs
  develop into pre-develop with a `chore/sync-develop-<date>` PR instead
- 2026-12-12 [domain] The V0 phone example "(555) 123-4567" has an exchange starting with 1,
  which real US numbering forbids. `toE164` checks only the area code
- 2026-12-12 [git] commitlint `subject-case` fails on upper case like `[B01]` in commit and PR
  titles. Write backlog ids lower case (`[b01]`)
- 2026-12-12 [infra] GCS buckets can't have both object versioning and a retention policy. Backups
  use the retention lock only
- 2026-12-12 [infra] registry.terraform.io may be blocked in sandboxes. Lock all platforms with
  `terraform providers lock -fs-mirror=<dir> -platform=linux_amd64 -platform=darwin_arm64 -platform=darwin_amd64`
  from zips checked against the release SHA256SUMS
- 2026-12-12 [docker] pgAdmin listens on IPv6 `::` by default and crash-loops where Docker has no
  IPv6 (our sandbox). `PGADMIN_LISTEN_ADDRESS: 0.0.0.0` fixes it. libpq ignores a passfile others
  can read, so compose writes it at start with mode 600
- 2026-12-12 [tooling] lefthook globs don't match root files unless `glob_matcher: doublestar` is set
- 2026-12-12 [tooling] dependency-cruiser: `exclude: "dist"` silently hid every npm package (their code is in `dist/`), so rules about npm imports never fired. Anchor excludes to our own folders.
- 2026-12-12 [design] Figma MCP exports add 40 px (1x) padding around a section. `scripts/design-export.py` relies on it.
- 2026-12-12 [ui] Tokens are synced from Figma (colors, space, radius, text styles). Figma's
  get_variable_defs needs a section node id (e.g. 41:309), not the page id
- 2026-12-12 [ui] react-native-web ignores CSS fonts unless the style names the family: every
  `textStyles` entry carries `fontFamily: "Geist"`, and Storybook registers "Geist" in `.storybook/fonts.css`

- 2026-12-11 [tooling] Biome 2.6 also formats Markdown (it re-aligns tables). Edit docs with that in
  mind: exact-match edits on table rows break after a format
- 2026-12-11 [mobile] `npx expo install` needs api.expo.dev. In a sandbox with no access, run
  `EXPO_OFFLINE=1 npx expo install <pkg>` to use the versions bundled with the SDK
- 2026-12-11 [tooling] Biome 2.6 renamed `linter.rules.recommended` to `preset`. Run
  `npx biome migrate --write` after a Biome upgrade
- 2026-12-11 [tooling] Turbo sends telemetry. Set `TURBO_TELEMETRY_DISABLED=1` (CI does)
- 2026-12-12 [ci] Root `scripts/*.mjs` are not in any workspace, so `pnpm test` (turbo) skips
  them. Their tests are `scripts/*.test.mjs` on `node:test`, run by `pnpm test:scripts` (CI + verify)
- 2026-12-12 [ci] Find "the image for this code" by git tree hash, not commit sha: the merge
  commit on `main` has a new sha but the same tree as the `develop` commit it promotes
- 2026-12-13 [design] Login screens now come from Figma (`design/mobile/onboarding-and-login`);
  the HTML login mockups are gone
- 2026-12-13 [design] Figma `get_metadata` of a whole page is ~1 MB: the tool saves it to a file
  (JSON array; the canvas XML is in one `.text` item, another item lists the selection). Take it
  out with `jq`. Metadata fetched before a Figma edit gives wrong crops: the script now stops on a
  size mismatch
- 2026-12-13 [design] `scripts/design-export.py` has no automated test: the repo has no Python test
  runner and CI does not run the script (it needs real Figma exports and Pillow). Check its paths by
  hand with a small fixture (xml + old manifest + one PNG) when you change it; a test is a separate chore
- 2026-12-13 [ci] claude-code-action skips (green check, no comment) when `claude-review.yml` differs
  from `main`. Any change to that workflow turns AI review off until it is promoted to `main`.
  Adding a label right after opening a PR cancels its review run (`labeled` trigger): rerun it
- 2026-12-13 [db] Two open PRs can both take the next backlog number (B53 twice: #44 and #46).
  The later one renumbers when it merges `pre-develop`; grep the PR body and spec for the old id
- 2026-12-13 [db] A timestamptz inside `jsonb_build_object` comes out as `2026-12-13T22:30:00.123456+00:00`,
  which `z.iso.datetime()` refuses (offset, microseconds). Repos map it with
  `new Date(value).toISOString()` (`jobs.repo.ts`)
- 2026-12-13 [security] A definer function that answers a saved row on retry must check the row is
  the caller's own and filter its answer by the caller's actions: roles are per-business action
  lists, so `job.create` alone must not read customers or other jobs (B10 security review)
- 2026-12-13 [mobile] Expo loads `.env` files only from its own folder (`apps/mobile`), never the
  monorepo root, so root `EXPO_PUBLIC_*` values were silently ignored. The mobile scripts now run
  the Expo CLI under `node --env-file-if-exists=../../.env` (B53 review). Root values then win over
  `apps/mobile/.env`: Expo never overwrites a var that is already set. Needs Node 22.9+
- 2026-12-14 [api] The `yaml` reader stops at 100 aliases, and `stringify` makes an alias for every
  repeated schema object, so the openapi drift test failed once the contract grew (B17).
  `write-openapi.ts` now writes with `aliasDuplicateObjects: false`
- 2026-12-14 [db] A custom setting (`set_config('jobs.x', ...)`) is no gate: any session can set it.
  Pair it with `current_user` = the owner of the function that may set it (B17 closed-money lock)
- 2026-12-14 [db] `ledger.entries` now has a foreign key from `settlement_entries`, so a plain
  `truncate` fails on the key (0A000) before the read-only trigger runs. Tests use `cascade` and
  check the trigger exists (B18)
- 2026-12-14 [api] `apps/api/openapi.yaml` is checked by `biome check`, but the writer's line
  wrapping differs from Biome's, so a fresh `pnpm contract` failed lint. The root `pnpm contract`
  now formats the file after writing it (B21)
- 2026-12-14 [api] The event bus is in memory (`createApp` makes one) and runs listeners after the
  change is committed, inside the request. A listener must catch its own errors (messaging logs a
  failed push) or the caller's request fails after its change was saved (B21)
- 2026-12-14 [db] An offer can outlive a membership: door functions that list techs (like
  `dispatch.open_offer_tech_ids`) re-check `identity.accepter_ids`, or a disabled tech still gets a
  push (B21 security review)
- 2026-12-14 [mobile] TanStack Query keeps answers after sign-out, and a query with
  `enabled: false` still returns its cached data. `QueryProvider` clears the cache when the
  signed-in person changes, so a customer lookup never reaches the next person on a shared phone (B12)
- 2026-12-14 [mobile] `zod` is not reachable from the app through `@jovi/shared`: the app has its
  own `zod` dependency (same major) for device data like the New job draft (B12)
- 2026-12-14 [mobile] `npx expo export --platform ios` bundles the app offline (`EXPO_OFFLINE=1`)
  and catches import and bundling errors the vitest suite can't see (no component runner). The
  phone app has no web target (owner web is `apps/web`, ADR 0016)
- 2026-12-14 [db] Close as "customer canceled" (B16) and the owner's cancel before taken (B66)
  both end in status `canceled`. Tell them apart by `tech_id` (set only once someone took it), or
  a retry check treats the other one as its own (B66 review)
- 2026-12-14 [security] Roles are per-business action lists, so a definer function that answers a
  whole job must check `job.view_all` too, not just the action it does (B66 security review)
- 2026-12-14 [mobile] TanStack Query keeps the last good `data` when a refetch fails, so a 404
  after a job stops being the tech's would leave its address and phone on screen. Tech job
  screens check "gone" before data (`features/tech-job/screen-state.ts`) and the work view uses
  `gcTime: 0` (B15 security review)
- 2026-12-14 [mobile] The app has no component runner, so what a screen does after an answer
  (cache write, navigation, read again) goes in plain `.ts` functions (`afterAccept`, `afterMove`)
  that vitest can check; a hook only applies them (B15 spec review)
- 2026-12-14 [mobile] `Alert.alert` does nothing on react-native-web (Storybook web), so a confirm
  question is an inline card (`ConfirmParts` in close job). A chip that opens more chips (Other →
  Check, Zelle, Venmo) must clear the old pick, or the screen shows one thing and sends another
  (B19 code review)
- 2026-12-14 [db] `jobs.jobs.status_changed_at` is set by a trigger on every status change, so a
  pgTAP fixture that sets it in the same update gets `now()`. Set it in a second update (B20)
- 2026-12-14 [mobile] TanStack Query's focus check listens for a web page's visibility, which a
  phone app doesn't have: `refetchInterval` keeps running in the background. Polling screens stop
  it with `AppState` and `useIsFocused` (`features/board/hooks/use-app-active.ts`, B20)
- 2026-12-14 [db] Day edges ("closed today") need the moment as an argument to test without a
  clock: `jobs.board_at(business, at)` is granted to no one and `jobs.board` passes `now()` (B20)
- 2026-12-14 [api] A timer has no person, so it has no token: `db.asSystem` runs as `jovi_api` with
  empty claims, and only a definer function made for it (`messaging.alert_unanswered_offers`, B22)
  may be called that way. Make its limit count rows to write, not jobs, or jobs whose owners
  turned the category off fill every batch forever
- 2026-12-14 [api] Cloud Run may throttle CPU between requests, so an in-process `setInterval` can
  run late. Fine while the database holds the truth and a sweep is safe to repeat; timer jobs
  move to pg_cron (ADR 0018, B93)
- 2026-12-14 [api] A rate limit by IP must read the LAST `X-Forwarded-For` entry (Cloud Run's front
  end appends the real peer); earlier entries are the caller's own and can be forged. `clientIp`
  in `platform/http` does this. The limiter (`platform/rate-limit.ts`) is per instance, so N
  instances allow up to N times the limit; B42 decides a shared store (B52)
- 2026-12-14 [db] `lock_timeout` also covers advisory locks, so a second tap waiting on
  `create_business`'s lock past 3 s answers 503 `database_busy` (retry-safe). Timeouts are set
  with `set_config(..., true)` in `asCaller`'s first statement, so they end with the transaction
  and never reach another pooled call. The 503 is retry-safe only because `create_business` is
  idempotent on its id; don't reuse it for a call that isn't (B51)
- 2026-12-14 [db] `platform.can()` in a policy runs per row; on jobs, ledger, customers and offers
  use `platform.my_business_ids_with(key)` as `business_id = any ((select ...)::uuid[])` (one
  initplan per query). `alter policy ... using (...)` swaps a policy with no drop, and the old
  suites prove the same rows (B40)
- 2026-12-14 [api] A guard in `mountRoute` (caller marked by `assertCan`/`assertMember`) fails a
  handler that checks no business, and a test reads every `*.routes.ts` to find the route. Any
  new route test with a fake handler must call `assertCan`/`assertMember` or the route gets 500 (B40)
- 2026-12-14 [mobile] `api.call` sends the token signed in at that moment, so anything sent later
  for a person (the close outbox) must check before each send that the same person is still
  signed in, or it goes out under someone else's name (`createSendRounds` `isOwner`, B28
  security review)
- 2026-12-14 [mobile] A device-stored list must not be written after a failed read (locked
  keychain), or the write replaces what could not be read; and an in-memory copy changes only
  after the write worked, so the screen never says "saved" for data that is not on disk (B28)
- 2026-12-14 [db] Supabase CLI v3 takes a database url as `db push --remote=<url>` (no
  `--db-url`) and needs no `supabase/config.toml`. It prints only host and port. Hosted
  migrations: `db-migrate.yml`; check a run against a local Postgres with the stub first
- 2026-12-14 [config] Supabase renamed its keys: publishable (`sb_publishable_`, was anon) and
  secret (`sb_secret_`, was service role). The app's name is `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  and its schema refuses an `sb_secret_` value, which would ship inside the app
- 2026-12-14 [docs] Biome formats Markdown tables: a wider cell re-pads every row, and open PRs
  that touch the backlog then conflict on every line. Ids B100+ are 4 wide, so rows from B95 on
  sit in a second table at the bottom of `backlog.md` (ADR 0016 PR)
- 2026-12-14 [web] Biome's CSS formatter lowercases hex colors and broke an exact-match drift test
  on generated `tokens.css` -> keep byte-for-byte generated files out of the formatter (B96)
- 2026-12-14 [shared] A `@jovi/shared` test using `node:fs` needs `@types/node` as a dev dependency
  or typecheck fails with TS2688 (B96)
- 2026-12-14 [ui] Local visual tests need `pnpm exec playwright install chromium-headless-shell`
  and `pnpm build-storybook` inside `packages/ui` first; /opt/pw-browsers is an older build (B96, B97)
- 2026-12-14 [web] A test helper in `src/` that imports vitest fails `pnpm boundaries`
  (no-dev-deps-in-prod-code) -> put such helpers in `apps/web/test/` (B97)
- 2026-12-14 [tooling] `check-structure` rejects a `*.test.ts` with no same-named source and no
  `index.ts` in its folder -> name tests after the real (kebab-case) file, or put guard tests next to
  a feature's `index.ts` (B97, B98, B100)
- 2026-12-14 [deps] `pnpm add pkg@x.y.z` re-resolved unrelated lockfile snapshots -> write the range
  in `package.json` and run plain `pnpm install` for a minimal diff (B97)
- 2026-12-14 [web] TanStack Router shows the root's bare "Not Found" for unmatched URLs even with a
  pathless layout `notFoundComponent` -> add a `$` catch-all route under the layout (B99)
- 2026-12-14 [web] Components with hooks can't be walked by the test `expand()` helper -> keep markup
  in a hook-free `XPanel` and hooks in a thin wrapper; fire the panel's handlers in tests (B99)
- 2026-12-14 [web] `createRouter({ routeTree, history: createMemoryHistory() })` + `await load()`
  works in node for route matching tests (B99)
- 2026-12-14 [web] A still-loading second query read as "no data" let the Empty frame show too early
  -> combine a page's queries in one plain `.ts` function; "loading" differs from "hidden"; a held
  view after a failed reload needs its own "stale" state, not the offline banner (B100)
- 2026-12-14 [shared] `formatDate` of a business `day` ("2026-12-15") in the business time zone shows
  the day before -> format `${day}T12:00:00Z` in UTC, since `day` is already the business day (B100)
- 2026-12-14 [web] vitest `projects` split by file name (`*.dom.test.*` -> happy-dom, rest node)
  needs no per-file env comments; `createRoot` + React `act` is enough for focus and keyboard tests
  -> name a test `.dom.test.tsx` when it needs a DOM (B120)
- 2026-12-14 [agents] An item branch cut before a bookkeeping merge can fail `pnpm verify` on
  `backlog.md` format -> merge `origin/pre-develop` before verifying, never edit backlog.md there (B120)
- 2026-12-14 [agents] red tests can't be committed or pushed (pre-commit typecheck, pre-push
  verify) -> test-writer leaves them uncommitted in the item clone; item-builder commits them with
  the code in the build phase (B23, B26, B83, B90, B91)
- 2026-12-14 [contract] a new route in `apiRoutes` (or its module's routes array) with no handler
  fails the drift test -> write the `defineRoute` file in the spec phase, register it with the handler
- 2026-12-14 [api] a contract change to an existing route's answer fails typecheck until the handler
  returns the field -> put it in the first build commit, with the handler (B83)
- 2026-12-14 [db] pgTAP as root has no role -> `su postgres -c "cd <clone> && scripts/db-test.sh <files>"`
- 2026-12-14 [testing] `check-structure` refuses a test with no source of the same name -> name
  route tests after the routes file (B23)
- 2026-12-14 [database] all "now" jobs made in one transaction share `created_at`; with the overlap
  rule a tech holding one is busy for the next -> fixtures pass `allow_overlap` or distinct times (B23)
- 2026-12-14 [mobile] Biome's RTL rule refuses `left`/`right` even for absolute grid placement ->
  use `start`/`end` from the first draft (B23)
- 2026-12-14 [mobile] pure view functions over `useInfiniteQuery` pages (`linesView`) let vitest
  cover paged lists with no component runner -> reuse for B89 (B91)
- 2026-12-14 [mobile] `formatMoney` prints a hyphen for negatives -> signed money lines use
  `ledgerLine` (U+2212), and "sees own only" is `seesOwnOnly` in `balance.ts` (B91)
- 2026-12-14 [api] `mapDbError` turns 42501 into 403 -> a route whose contract answers 404 for a
  non-member catches it and throws `notFound` itself (B26)
- 2026-12-14 [mobile] a new signed-in stack screen needs its own `<Stack.Screen>` inside
  `Stack.Protected` in `app/_layout.tsx` (B26)
- 2026-12-14 [db] `if not x = any(...)` is null for a null x and skips the raise -> wrap membership
  checks in `coalesce(..., false)` (B26)
- 2026-12-14 [db] a preview read must not go through `for update` doors (`close_check`) -> give it
  a lock-free door (`jobs.close_peek`) with the same checks (B90)
- 2026-12-14 [ci] A staged red test left unformatted fails `pnpm verify` at Biome -> test-writer runs
  `biome format` on its new files before handing off (B136)
- 2026-12-14 [testing] Design frames show 2025 sample dates ("Thursday, Dec 11"); copied as 2026-12-11
  they name the wrong weekday -> check a pinned date's real weekday (B104)
- 2026-12-14 [web] `vi.mock("../../api")` replaces the whole module, so helpers next to `getApi`
  vanish in tests -> result helpers live in `apps/web/src/api-failure.ts` (B104)
- 2026-12-14 [web] Newer Intl time formats put a narrow no-break space in "2:40 PM", so word checks
  miss it -> build clock text with `t()` keys (B104)
- 2026-12-14 [shared] a route added to a module's routes array breaks that module's route-list test
  in `packages/shared/src/contract/<module>.test.ts` -> add its line in the same commit (B90)
- 2026-12-14 [db] a new definer function granted to `jovi_api` fails `business_isolation.sql`
  (definer allow list) only in the full pgTAP run -> add it there and run all of `scripts/db-test.sh` (B90)
- 2026-12-14 [mobile] a plain `.ts` logic file can't import a feature door that also exports
  screens (vitest can't load React Native) -> copy the small route shape or share a logic-only file (B74)
- 2026-12-14 [mobile] `formatDate(..., show: "time")` gives `9:05 AM` (narrow space) on current
  ICU -> replace ` ` when a test or layout expects a plain space (B74)
- 2026-12-14 [testing] the red migration check expected every created function to still exist, but `many_businesses` drops two -> a migration check must replay creates and drops in file order (test fixed to do so, assertion kept)
- 2026-12-14 [db] roles are per cluster, so parallel test databases race on the migrations that create roles -> `startTestDb` holds an advisory lock on the maintenance db while it migrates
- 2026-12-14 [testing] commitlint caps the header at 72 chars and the hook fails quietly in a chained command -> check `git log -1` after every commit before pushing
- 2026-12-14 [testing] a superuser test harness must refuse non-local hosts before it connects -> `startTestDb` allows only a socket path, localhost, 127.0.0.1 or ::1; dependency-cruiser keeps `platform/testing` out of shipped code
- 2026-12-14 [ci] making an API env var required breaks the docker smoke runs in ci.yml and deploy.yml -> add fake values to both in the same PR
- 2026-12-14 [api] The pre-push hook runs the app drift test (served routes = contract), so a spec phase cannot push a route in `apiRoutes` before its handler -> define and export the route in the spec phase, add it to the module's routes list and commit `openapi.yaml` in the build phase
- 2026-12-14 [db] A spec asked for direct `jovi_api` table grants, which `business_isolation.sql` (ADR 0014) forbids -> spec new tables as "RLS on, no policy, no grant, definer functions only" (like `identity.invites`) from the start
- 2026-12-14 [db] In one pgTAP statement a `stable` function does not see rows a volatile function wrote earlier in the same statement, and `and` order is not fixed -> one statement per step (one `as_role` call each); a `void` result is `''`, not null, so test it with `select count(*) = 1 from f(...)`
- 2026-12-14 [api] Public pre-login routes trip the record-check scan -> mark them `noBusinessCheck` with a reason and add them to the pinned list in `record-checks.test.ts`
- 2026-12-14 [api] B52's join-invite per-address limit is skipped when `TRUSTED_PROXY_COUNT` >= 1 and there is no `X-Forwarded-For` (the address is `unknown`); only its per-user limit applies -> the SMS limits count `unknown` instead; revisit join if abuse shows
- 2026-12-14 [api] Minting a Supabase session inside the code's `for update` transaction held a pooled connection and a row lock across several HTTP calls -> claim the code in a short transaction, call the vendor outside it, release the claim on failure
- 2026-12-14 [api] Address-keyed limits can be dodged by rotating IPv6 addresses inside one /64 -> key IPv6 by /64 (`addressForLimits` in `platform/http`)
- 2026-12-14 [db] Migrations merged into pre-develop while this branch was open had later timestamps; `supabase db push` refuses an older unapplied one -> after merging pre-develop, rename an unmerged migration so it is the newest
- 2026-12-14 [db] `scripts/db/supabase-stub.sql` lacked `auth.users.created_at` (real Supabase has it) -> add stub columns when a function reads them
- 2026-12-14 [db-tests] a row-lock race gate that waits for N backends with the holder's pid in `pg_blocking_pids()` never reaches N=2: Postgres queues the 2nd waiter behind the 1st (tuple lock), not the holder -> walk the chain (recursive CTE over `pg_blocking_pids`) from the holder's `pg_backend_pid()`, and keep the gate wait (1 s) below the API `lock_timeout` (3 s)
- 2026-12-14 [db-tests] to prove both branches of a race, start the calls one by one behind a held row and wait until each is seen waiting; Postgres hands the row out in queue order -> the order is forced, no flaky "either one wins" asserts
- 2026-12-14 [db] a definer function with per-row calls to `set search_path` functions (not inlinable) priced the plan over `jit_above_cost`; JIT took ~4 s on a cold CI runner for a few-ms query -> `set jit = off` on such functions, or keep per-row function calls out of hot queries
- 2026-12-14 [agents] item-builder spec phase says commit `openapi.yaml`, but `app.test.ts` refuses a contract route the app does not serve, so verify fails -> define the route in the spec phase, add it to `jobRoutes` and run `pnpm contract` with the red tests (fix item-builder.md wording)
- 2026-12-14 [db] a new `jovi_api` definer function fails `business_isolation.sql` test 9 (allowed list) until added there -> add it to that list in the same migration PR
- 2026-12-14 [db] `create index concurrently` can't run through `supabase db push` (each file is one implicit transaction), though `scripts/db-test.sh` (psql autocommit) would accept it -> own migration with plain `create index if not exists`, per migrations.md
- 2026-12-14 [db] a definer list for "own" rows must still check a live action (`my_business_ids_with`), not just `tech_id = me` -> pair every own-row path with the action the role model uses (`job.update_status` for working jobs)
- 2026-12-14 [api] a `signed_in` route can't list 403 (`RouteError` union) and `errorsOf` adds 403 only for permission routes -> 403 is now allowed in `errors` for definer-checked `signed_in` routes
- 2026-12-14 [repo] a test file must sit next to a same-named source (`check-structure`), so `job-search.sql.test.ts` was refused -> name SQL guard tests after the repo that calls the function
- 2026-12-14 [api] mapping 11 optional filters with `x ?? null` in one use case trips Biome cognitive complexity (16 > 15) -> use a tiny `orNull` helper
- 2026-12-14 [api] a zod `superRefine` on the config schema hides `.shape`, which `apiConfigKeys` and the drift tests read -> keep the plain `z.object` as `configFields` and refine a second const
- 2026-12-14 [agents] `gh pr view` fails in Claude Code sessions (GraphQL blocked) -> use `gh api repos/<owner>/<repo>/pulls/<n>` for PR body reads and edits
- 2026-12-14 [api] message fields that end up in mail headers (replyTo, unsubscribe URL) went to the vendor unchecked -> validate header-bound fields once at the port (`checkMessage`) and call it from every adapter, fake included
- 2026-12-14 [testing] red tests that add a field to Caller broke older toEqual tests -> test-writer updates existing exact-shape assertions in the same red commit
- 2026-12-15 [db] Realtime postgres_changes sends whole rows past the Data API -> never publish a table with personal columns; publish a signal table (business id + time) and let the client ask the API
- 2026-12-14 [web] a throttle that counts every board ask (also the one for coming back live) delays the first real event by 1 s -> count only event asks in `lastAskAt`
- 2026-12-14 [db] `su postgres -c scripts/db-test.sh` on a clone under /tmp fails to read files when the clone is not world-readable -> `chmod -R o+rX <clone>/supabase <clone>/scripts` first
- 2026-12-15 [db] every job gets a job_events row and job_events is append-only, so a job can't be hard-deleted today -> the future scheduled hard-delete job needs a plan for job_events
- 2026-12-15 [specs] acceptance dates copied from design frames keep the frame's year (2025); in 2026 Dec 8 is a Tuesday -> check the weekday of every spec date against the year the test pins
- 2026-12-15 [web] a local `LoadError` copied the shared `ErrorState` only to change its body and add a card -> `ErrorState` now takes optional `body` and `minBlockSize` (surface card); extend the `ui` component, never copy it
- 2026-12-15 [web] Biome caps cognitive complexity at 15; a page panel with many states hits it fast -> keep the panel to state switches and move banner and grid into components
- 2026-12-15 [agents] the `item-builder` and `db-reviewer` agent types can be missing from the session's agent list -> run general-purpose (opus for item-builder, sonnet for db-reviewer) told to read `.claude/agents/<name>.md` as its role
- 2026-12-15 [web] a cursor-paged list needs "back" to ask page one again, but the held rows should stay while it loads -> TanStack `placeholderData` (only when the business is the same) with `gcTime: 0`: no stale page served from cache, no blank flash, personal rows leave memory
- 2026-12-15 [web] clearing the search must not wait for the debounce, or the next ask still carries the old `q` -> the debounce hook returns a setter that sets the asked text at once
- 2026-12-15 [web] a page that falls back to the browser time zone while the business one loads builds wrong date ranges silently -> don't ask a time-based search until the business time zone is known
- 2026-12-14 [git] commitlint caps the commit header at 72 characters, and the `[bNNN]` tag counts toward it -> keep the `type(scope): words [bNNN]` header under 72.
- 2026-12-14 [api-test] restoring a mock entry from a `Record<string, fn>` in a test fails typecheck because the value can be undefined -> guard it (`if (original) …`) inside a `finally`.
- 2026-12-14 [mobile] `npx expo install` of a package with a config plugin (datetimepicker, expo-location) also writes the plugin into app.json -> review the app.json diff after an expo install.
- 2026-12-14 [mobile] the expo-location config plugin turns the always, motion and background permissions on by default -> set each to `false` in app.json when only "while using" is needed.
- 2026-12-14 [mobile] Biome's noEmptyBlockStatements fails a never-answering `new Promise(() => {})` in tests -> put a short comment inside the block.
- 2026-12-15 [mobile] a new native module imported at the top of a file crashes older dev clients on load -> check with `requireOptionalNativeModule` from `expo`, load it lazily with a fallback; the app has no logger yet, so say why a catch logs nothing.
- 2026-12-15 [design] design sample numbers can disagree with their own math ($3,960 / 41 shown as $96) -> test the API field, not the design sample.
- 2026-12-15 [mobile] Biome's complexity limit of 15 trips on one function that builds a text line with optional parts -> move each optional part into its own small helper.
- 2026-12-15 [db] a pgTAP test that reads `page -> 'entries' -> 0` breaks when the newest entry is a different kind -> pick the entry with `jsonb_array_elements` and a filter on `job_id`/`kind`.
- 2026-12-15 [api] `record-checks.test.ts` finds a handler's end by the text `\n  });`, so a one-line arrow handler fails it -> write `mountRoute` handlers with braces; a new `noBusinessCheck` route must also be added to its allow list (do it with the red tests).
- 2026-12-15 [db] two runs picked the same migration timestamp (`20261215020000`) on different branches; Supabase keeps one row per version -> before marking a PR ready, check its migration versions against `origin/pre-develop` and rename to a later one
- 2026-12-15 [agents] the pre-push hook runs `verify:changed`, so `test-writer`'s red commit can't be pushed on its own -> keep the red commit local and let the build phase push red + green together (same clone); say so in the build prompt so `item-builder` doesn't reset it away
- 2026-12-15 [agents] `item-builder` and `db-reviewer` were not offered as subagent types in a cloud run -> run them as a general agent told to read and follow `.claude/agents/<name>.md` (opus for item-builder, sonnet for db-reviewer)
- 2026-12-15 [api] (#162) a GET route needs a security definer read function too: `jovi_api` has no table grant -> name the read function in `shape.md` and add it to the `business_isolation.sql` allowlist
- 2026-12-15 [api] (#162) widening a shared repo port breaks every fake typed against it -> give a new use case its own port
- 2026-12-15 [api] (#163) adding a field to a DB answer (`push`) breaks every fake row of it -> add the field to all fixtures in the same commit
- 2026-12-15 [db] (#163) a new own-rows-only table changes `business_isolation.sql`'s "Dan sees what the owner sees" checks -> add it to the owner-only exclusion list with fixtures for every membership
- 2026-12-15 [db] (#187) erase tests that seed different values per table hide copies (job address = customer last address; stored idempotency answers) -> seed the same personal value everywhere it can live, including `platform.idempotency_keys.answer`; clear answers (409 on replay), never delete keys
- 2026-12-15 [db] (#188) a statement that calls a deleting function and reads the table still sees the old rows (one snapshot) -> run the action in its own statement, then assert
- 2026-12-15 [db] (#207) pgTAP helper `array_agg(... order by 1)` sorts by the constant 1, not the text, so the list keeps row order (same pattern in 9 other test files) -> order by the expression itself
- 2026-12-15 [shared] (#202) `RouteError` has no 401 and the shared client signs out on any 401 -> a public route's "log in again" answer uses 422 (like `code_invalid`)
- 2026-12-15 [git] (#202) the lefthook typecheck runs on the working tree, not the staged files -> confirm red with the build stashed (`git stash --keep-index -u`), then commit the tests with the build back in place
- 2026-12-15 [db] (#202) `sh scripts/db-test.sh` fails on `set -o pipefail` (dash) -> run it with `bash`
- 2026-12-15 [web] (#202) supabase-js reads the session from its storage on every `getSession` -> to keep a log in out of the tab, hold the storage in memory during `verifyOtp` and drop it; never `signOut` (that ends the session on the server)
- 2026-12-15 [api] (#202) GoTrue answers 429 for its per-IP limit, a 4xx that is not a dead session -> treat 429 as unavailable (503), never as `ended`, so no cookie is cleared
- 2026-12-15 [mobile/tests] (#200) test-writer guessed weekday names and a job status that does not exist -> check weekday names with `Intl`, typecheck red tests before handing off
- 2026-12-15 [supabase] (#197) `analytics` schema was granted only to `jovi_api` -> the first table there the app reads needs `grant usage on schema analytics to authenticated, service_role`
- 2026-12-15 [database] (#197) schema-level `alter default privileges in schema X revoke execute ... from public` saves nothing -> revoke each function, or add one global revoke
- 2026-12-15 [api] (#204) a test that calls `response.json()` then `response.clone()` fails: the body is already read -> read the body once into a variable and check it
- 2026-12-15 [shared] (#204) `scripts/check-structure.mjs` refuses a test with no same-named source next to it -> put contract tests in the test file of the contract file that holds the routes
- 2026-12-15 [mobile] (#204) `ReturnType<typeof vi.fn>` mocks do not typecheck as typed deps -> use `Mock<Deps["fn"]>` and `vi.fn<Deps["fn"]>(...)`
- 2026-12-15 [api] (#204) a route that only ran `assertCan` before a paid vendor call was a B29 blocker; `jovi_api` cannot run `platform.can` directly -> add a small definer check (`jobs.check_job_create`, raises 42501) granted to `jovi_api` and call it before the vendor
- 2026-12-15 [config] (#204) docker smoke in ci.yml/deploy.yml leaves APP_ENV unset (= local), so a var required only in staging/prod (superRefine on APP_ENV) does not break it -> prefer env-scoped requirements over plain required
- 2026-12-15 [db] (#205) in the agent sandbox `scripts/db-test.sh` works only as `sudo -u postgres`, while `pnpm test:db` works as root with `TEST_DATABASE_URL=postgres:///postgres?host=/var/run/postgresql`
- 2026-12-15 [api] (#205, #196) a contract route with `noBusinessCheck` also needs its id in the allow-list of `platform/http/record-checks.test.ts` -> `test-writer` adds it in the red step with the contract route
- 2026-12-15 [mobile] (#205) `formatUsPhone` gives "+1 (555) 123-4567"; list designs show "(555) 123-4567" -> strip "+1 " in the feature until a second screen needs it, then add an option to the shared formatter
- 2026-12-15 [api-tests] (#196) `jobs.search_jobs` always returns `customer_id` (only name and address are hidden for techs) -> copy hidden-field shapes from `job-search.repo.ts` in fixtures
- 2026-12-15 [db] (#196) `audit.record` is a raw definer with no checks -> give the API a narrow definer per action (`audit.record_export`: actor from `auth.uid()`, member check, fixed action, counts only), never the raw one; add new `jovi_api` definers to `supabase/tests/business_isolation.sql`
- 2026-12-15 [api] (#196) ExcelJS `xlsx.load` types want its own `Buffer` -> pass `bytes.slice().buffer as ExcelJS.Buffer` in tests
- 2026-12-15 [api] (#196) the API is one tsup ESM bundle with every dep inlined, so a CJS dep calling `require("crypto")` (exceljs) crashed only in the Docker smoke -> `tsup.config.ts` has a `createRequire` banner; after adding a dep run `pnpm --filter @jovi/api build && node apps/api/dist/server.js` and curl /health
- 2026-12-15 [autopilot] (mobile run 591bbebf) the hooks refuse a red commit and a red push -> keep the red tests local (staged or committed) and tell `item-builder` to build on top without resetting
- 2026-12-15 [autopilot] (#204, #205, #196) migrations named when a spec started sorted before one merged later (`20261215045000_settled_fix`), the AI review blocked it -> right before marking ready, rename the item's migration to sort after the newest on `origin/pre-develop`
- 2026-12-15 [mobile] (#218) test-writer passed a placeholder `{ jobType: "..." } as never` to a flow that reads `jobType.fields` -> red tests for New job flows should reuse the `JobType` fixture shape from `assign.test.ts`
- 2026-12-15 [mobile] (#218) a zod `.transform` on `draftSchema` fills fields for drafts saved before a change when the default depends on another field (`who` from `assignTo`) -> use it instead of `.default()` in that case
- 2026-12-15 [db] (#213) a definer function that looks a row up before `platform.can` tells a refused caller which ids exist -> call `can()` first, keep a `not_found` guard for a removal racing in between
- 2026-12-15 [db-tests] (#213) an acceptance line about a close is only proven by running close_view then close_job in pgTAP, not by reading the percents -> add a `pg_temp.close(n)` helper that follows the API's order
- 2026-12-15 [testing] (#221, #223) `pnpm structure` rejects a test file with no source file of the same name (e.g. `job-number.routes.test.ts`) -> put tests for a route in its routes file's own test file
- 2026-12-15 [db] (#221) bulk loads with `session_replication_role = replica` skip the numbering trigger -> give `number` in the insert
- 2026-12-15 [db] (#221, #226) pgTAP tests that list `jobs.jobs` columns or close-view answers (`close_job.sql`, `close_preview.sql`) break when the table gains a column -> update them and `audit.columns` in the same PR
- 2026-12-15 [agents] (#221) a contract field turned required broke two other lanes' fixtures that merged the same hour (pre-develop red until #229) -> after a field turns required, grep every app's fixtures for the schema, and re-check pre-develop CI after merging
- 2026-12-15 [db] (#222) the audit row lists only columns whose value changed, so a fixture already at the erased value never appears in it -> give every column an audit test checks a non-erased starting value
- 2026-12-15 [db] (#208) a status-changing SQL function with no `and state=...` guard undoes another worker's result once a lease runs out -> add a state guard to every function that changes outbox or lease state
- 2026-12-15 [api] (#208) the in-memory bus stops at the first listener that throws, so outbox retries cover all of an event's listeners at once -> add per-listener delivery tracking when an event gets a second listener
- 2026-12-15 [git] (#226) merging a red pre-develop blocks the pre-commit typecheck hook, not just verify -> merge pre-develop only when it is green, or land the fixture fix first
- 2026-12-15 [agents] (#226) two lanes picked the same migration version (`20261215070000`) again -> before pushing a migration, list migration files in every open PR, not only pre-develop; and a branch's older version than pre-develop's newest must be renamed later (#208)
- 2026-12-15 [api] (#230) an http route test can't import `adapters/crypto` (hex adapters don't cross) -> hash in the test with `node:crypto`, or export the helper through `application`
- 2026-12-15 [db] (#242) a pg_cron job runs as the job owner with no API caller, so it can't use `platform.add_event` paths that check `can()` -> queue pushes from cron through `messaging.queue_pushes`, not the event outbox helpers
- 2026-12-15 [test] (#242) a red count test written before fixtures existed assumed 2 rows, the fixture only makes 1 -> read the fixture setup before fixing an expected count, and say why in the commit
- 2026-12-15 [agents] (#240, #241) a doc commit pushed after the AI review leaves the review older than the head -> push docs before marking ready, or re-add `ai-review` before merging
- 2026-12-15 [web] the shared API client already turns a thrown fetch into a failed result, so 429 and network on web session refresh needed no code, only tests -> check `createApiClient` before adding try/catch around `client.call`
- 2026-12-15 [web] a dom test that fires `offline` leaves TanStack Query's `onlineManager` offline after unmount, so later tests ask nothing -> call `onlineManager.setOnline(true)` in `afterEach` of any dom test that goes offline
- 2026-12-15 [web] US phone without "+1" is copied in mobile and web customers -> move a `formatUsPhoneLocal` into `@jovi/shared` next time either changes
- 2026-12-15 [shared] `monthBounds` is `businessTimeToUtc(day 1, minute 0)`; the phone's own offset loop was a second copy of zone math -> build month or day bounds on `businessTimeToUtc`, never a new offset helper
- 2026-12-15 [web, mobile] Biome's cognitive complexity limit (15) trips pages and screens with many state branches -> put each state in a small subcomponent and words in pure functions from the start
- 2026-12-15 [db] two lanes merged migrations with the same version (`20261215062000`) a minute apart, and a db test inserting with triggers off missed the newly required job `number` (#229) -> compare migration versions with `origin/pre-develop` right before merging, not only before ready; set every not-null column in bulk test inserts
- 2026-12-15 [web] staged red tests plus `git merge` of a moved base: stash, merge, `git stash pop --index` keeps them staged -> do that instead of resetting when red tests are uncommitted
- 2026-12-15 [web] the shared `Button` had no `disabled` and `StatusPill` only took job statuses -> added `disabled` and a toned `Pill` in `features/ui`; use them for any off-while-offline send or non-job status
- 2026-12-15 [ui] a StateCard baseline made locally passed locally but failed CI `visual` on text anti-aliasing (#256) -> use the CI run's `visual-report` `*-actual.png` as the baseline; it passes locally too (within 1%)
- 2026-12-15 [mobile] A pure feature file can't import `ApiFailure` from another feature's door (the door pulls Expo modules into vitest) -> throw a local error with the code in the pure file and turn it into `ApiFailure` in the hook
- 2026-12-15 [mobile] "Sending the same status again is safe" missed the case where a later move also landed: a resend then gets 409 `illegal_status_change` -> on a 409 for a queued move, read the job and count it sent when it is at or past that status
- 2026-12-15 [mobile] A wipe tied to "this process saw the user change" misses kills, crashes and module load after sign-in -> keep an index of whose data is on the phone and sweep it once the session loads; await the wipe inside sign out
- 2026-12-15 [mobile] A phone copy of customer data needs an age limit from the visibility rule (product-spec 8.6: 24 h after close) -> store `savedAt`; a copy made while the job is active can use 24 h from saving
- 2026-12-15 [mobile] The shell can't import a feature that imports the shell (tech-job -> my-schedule -> shell would loop) -> the feature pushes what the shell shows into a small shell store (`setWaitingCount`)
- 2026-12-15 [mobile tests] a shared fixture object holding a queued-answer array (`noneUnavailable`) is emptied by the first test's `shift()`, so later tests see no answer -> build fake answers per test with a function, not a shared const
- 2026-12-15 [db] (#249) in Postgres `-` binds tighter than `#>`/`->`, so `j #> '{a}' - 'k'` fails with "operator is not unique: unknown - unknown" -> wrap the path read in parentheses before removing a key
- 2026-12-15 [api] (#249) `createPostgresAuditLog` accepts only `export.run` with `after: { jobs }` (strict) -> any new export must record just its job count, or the real audit door refuses it while the in-memory fake passes
- 2026-12-15 [db] (#249) a read that must agree with an existing view (`getSettlement`) can call that view's definer (`ledger.settlement_view`) from the new definer -> same caller check and same object for free
- 2026-12-15 [db] (#249) `analytics.history_months` scans up to 120 months, and the owner view of `ledger.unsettled_in` can't use an index on `(business_id, created_at)` -> cost to watch as ledgers grow; add or reshape the index if the months read slows
- 2026-12-15 [db] a new business table gets the audit trigger, so a pgTAP "no audit row changed" check must leave out the new table's own rows -> compare `audit.log` filtered by `table_name`
- 2026-12-15 [db] pgTAP `format('%s', bool)` gives `t`/`f`, not `true`/`false` -> cast booleans to text in expected strings
- 2026-12-15 [mobile] a tech can't read the business name (`getBusinessDetails` needs `business.manage`) -> a tech screen that shows it gets it from its own route's answer until B80 (`GET /v1/me`)
- 2026-12-15 [ui] On web (Storybook) a multiline TextInput shows two rows and does not grow; native does -> give multiline fields a min height so the visual baseline shows the full text (B115)
- 2026-12-15 [api] (#253) a fake DB that answers every call as `{ answer }` breaks `onceOnly`, which reads the key claim as `claim` (500 in the route test) -> in route tests of once-only routes, answer `claim_idempotency_key` with `[{ claim }]`
- 2026-12-15 [db] (#253) `sent_at default now()` is the transaction start, so a reopen and a notify in one pgTAP transaction see the old time -> stamp a reopen with `clock_timestamp()` when a later check compares against it
- 2026-12-15 [db] (#253) a move outside `jobs.is_legal_move` (here back to `new`) can pass `check_status_move` through a transaction-local setting holding the job id, set only by the one door function, and a guard trigger that checks `current_user` is the door's owner (a definer trigger can't see the updater) -> keeps F3's legal order unchanged for every other writer, service_role included
- 2026-12-15 [db] `platform.set_updated_at` overwrites any `updated_at` the test or function sets -> tables whose list order matters inside one transaction set `updated_at = clock_timestamp()` in their function instead
- 2026-12-15 [tests] test-writer fakes that build Postgres timestamps by string edits got the ms wrong -> build them with `new Date(ms).toISOString()` and only swap `Z` for `+00:00`
- 2026-12-15 [db] a migration renamed during review to dodge one open PR's version still hit a third PR's version merged minutes earlier (#269) -> right before the merge call, list `origin/pre-develop` migrations and compare versions
- 2026-12-15 [docs] Prettier and Biome indent wrapped list lines in .md differently; only Biome passes verify-changed -> run biome format on spec markdown
- 2026-12-15 [database] the red pgTAP fixture gave arrived job c5 to Dan, who has job_changed off, while expecting him to be notified -> when a test needs a notification to land, give the job to a tech with default settings; fixture fixed (c5 -> Ann), assertions unchanged
- 2026-12-15 [db] "Is anything else still active?" checks after a row lock race across rows: two calls each lock their own row and see the other's row as unchanged -> lock every row the check reads (in id order) before changing anything
- 2026-12-15 [db] gen_random_uuid() in an uncorrelated lateral runs once -> put it in the select list of a subquery
- 2026-12-15 [api] contract bodies can be unions (closeJob) -> don't assume ZodObject
- 2026-12-15 [db] a pgTAP helper statement that prints a bare "ok" row is read by pg_prove as a test line -> helper statements must never answer the word ok
- 2026-12-15 [db] A plan test that only asks for "an index, no Seq Scan" on `jobs.jobs` or `ledger.entries` cannot fail. Both tables have several indexes that start with `business_id`, so the planner falls back to one of them -> name the index the hot query must read through, and drop it once to see the test fail
- 2026-12-15 [db] A foreign key index that is partial on `<key> is not null` serves foreign key lookups, but the B176 rule only counts `deleted_at is null` -> make foreign key indexes plain (not partial), or change the rule in a spec first
- 2026-12-15 [db] `create index if not exists` skips quietly when an index of that name already exists, even if its columns differ -> before writing an index migration, look up its names in `pg_class`
- 2026-12-15 [db] `schema_rules.sql` checks the whole schema, so a table another PR merged (B153 `jobs.saved_filters`, user_id key with no index) turned this branch red only after merging pre-develop -> merge `origin/pre-develop` and rerun `scripts/db-test.sh` before merging any PR that adds tables (now in the `db-migration` skill)
- 2026-12-15 [db] `create_job` refuses a past `scheduledAt`, so seeding last month's history through it is impossible -> seed past jobs with plain inserts and make ledger rows with `ledger.record_job_close` (the function `close_job` calls), so triggers and sums stay real
- 2026-12-15 [api] The tech work view answers 404 for any job not in accepted, on the way or arrived -> load and smoke tests pick a tech's job ids from their active jobs only
- 2026-12-15 [ci] k6 keeps a tagged submetric (`http_req_duration{step:75}`) in the summary only when a threshold names it, and a submetric's rate is over the whole run -> add an always-true threshold per tag and compute per-step rate from the count
- 2026-12-15 [agents] The autopilot container may not run a downloaded k6 binary -> check the stack with a Node dry run of the same call mix and let the PR's workflow run be the first k6 run
- 2026-12-15 [ci] A script that reads its own env name (`LOAD_MODE`) while the workflow exports another (`MODE`) passed every unit test and gave 3x wrong numbers -> test CLI scripts by running them with only the env the workflow step has
- 2026-12-15 [infra] A "local only" Postgres guard that checks host names misses `hostaddr=`, `service=`, `PGHOSTADDR` and `PGSERVICE` -> treat any of them as remote
- 2026-12-15 [db] two lanes reserved the same migration version at the same minute (103000) -> a test now fails on repeated versions; reserve versions with lane-specific seconds
- 2026-12-15 [ci] check-pr.mjs counted only .test.ts as tests, so a fix tested by scripts/*.test.mjs failed spec-and-tests -> it now counts .test.mjs too (#274)
- 2026-12-15 [agents] after an API cutoff the container restarts and local Postgres is down -> run `pg_ctlcluster 16 main start` before DB tests
- 2026-12-15 [scripts] a `node --test` started from inside another test reports to the parent's runner and its output is lost -> remove `NODE_TEST_CONTEXT` from the child's env
- 2026-12-15 [ci] `pg_dump -n <schema>` leaves out roles, extensions and triggers on tables outside those schemas (e.g. our trigger on `auth.users`) -> the restore makes roles itself; the check covers data, not those objects
- 2026-12-15 [ci] Postgres errors quote row values in DETAIL/CONTEXT/LINE, `Key (x)=(value)` and "..."/'...' -> scripts that may print restore errors keep only ERROR lines and blank `=(...)` and quoted text
- 2026-12-15 [ci] `eval "$(cmd)"` hides a failure of `cmd` from `set -e` -> assign to a variable first, then eval
- 2026-12-15 [ci] a connection pooler may drop startup options like `PGOPTIONS` -> after connecting, check the setting (`show transaction_read_only`) instead of trusting it
- 2026-12-15 [scripts] shell scripts that talk to Postgres can be unit-tested with fake `psql`/`pg_dump` on PATH (see `restore-check.test.mjs`) -> no database needed in `pnpm verify`
- 2026-12-15 [specs] (#261) Biome formats markdown tables in spec files during the commit hook -> run `pnpm exec biome format --write` on the spec folder before committing
- 2026-12-15 [web] (#261) a page mounted by a TanStack `RouterProvider` does not render again when the test calls `root.render` again (matches are memoized), so a plain-function auth fake never shows a business change -> in router dom tests remount (`key`) on each open, or give the fake a store (`useSyncExternalStore`) like the real `useBusinesses`
- 2026-12-15 [web] (#261) `queryClient.clear()` does not wake mounted `useQuery` observers -> remount the page after `clear()` in dom tests, or use `resetQueries`
- 2026-12-15 [agents] (#263) B106 thought B27's export had no per tech data -> read the export code before writing a follow-up row
- 2026-12-15 [api] (#263) a group-sort-lay-out sheet builder in one function hit Biome's cognitive complexity limit (15) -> split grouping, order and row into small helpers from the start
- 2026-12-15 [testing] (#268) `pnpm structure` refuses a test with no source file of the same name -> test-writer names page tests after a real or planned source file
- 2026-12-15 [web] (#268) a second query on a page made older page dom tests fail: their fake API answers unknown routes `internal`, and a never-resolving fake hung `invalidateQueries` under fake timers -> give old fakes a valid answer for the new route
- 2026-12-15 [db] (#268) the red tests did not add the new `jovi_api` definer function to `tests/business_isolation.sql` -> test-writer adds it with the pgTAP file
- 2026-12-15 [web] (#280) the raw hex color check in `css-variables.test.ts` scans test files too, so job numbers like "#1842" fail it -> build them in tests with a helper (`jobNumber(1842)`) instead of writing the literal
- 2026-12-15 [testing] (#278) a red SQL "counts nowhere" check scanned the whole breakdowns answer, where `revenue_by_month` rightly holds the previous month's job -> test only the lists under test
- 2026-12-15 [db] (#278) changing the columns a SQL function returns needs `drop function` then `create` in a new migration; SQL-language callers are not tracked as dependents, so recreate them in the same file
- 2026-12-15 [web] (#289) moving page state (This month's month) into the URL search loses the "current month" anchor -> keep the no-month query as the menu's anchor and ask the picked month beside it
- 2026-12-15 [web] (#289) a test cast `as ComponentType` for a route component fails typecheck -> cast to the function type of the fallback component
- 2026-12-15 [agents] `item-builder` was not a registered agent type in the run's session (agents load at session start) -> run it as a general-purpose agent on Opus that first reads `.claude/agents/item-builder.md`
- 2026-12-15 [db] (#273) A new business table without an `id` column fails `audit.capture_change` (row_id not null, 23502) -> every audited table keeps `id uuid` PK, even a one-row-per-job table
- 2026-12-15 [db] (#273) A new business table must get fixture rows in `business_isolation.sql` for both businesses, or its first test fails -> add the insert with the table
- 2026-12-15 [security] (#273) An API that answers a distance to a hidden point from a caller-given point leaks the point by trilateration -> coarse steps, a per-user-per-record rate limit, and answer only while the caller still needs it (open offer)
- 2026-12-15 [api] (#273) Saving a side row after an idempotent create on `created` or `existing` lets a replay overwrite later edits -> write side rows only on `created`
- 2026-12-15 [mobile] (#287) the app has no `@types/node`, so `import { createHash } from "node:crypto"` in a test fails typecheck -> type the call and load it with `process.getBuiltinModule("node:crypto")`
- 2026-12-15 [mobile] (#287) `"\0" + digit` in a TS string is an octal escape and fails typecheck (TS1487) -> write `"\x00"` before a digit in byte fixtures
- 2026-12-15 [mobile] (#287) a feature door that reaches native code breaks vitest for every importer -> put the `require` of the expo adapter inside a function (`photos/device.ts`), never at the top of a door file
- 2026-12-15 [mobile] (#287) a JPEG metadata drop-list missed APP3-15, MPF in APP2, APPn between progressive scans and bytes after EOI -> clean with a keep-list and walk every segment to EOI
- 2026-12-15 [mobile] (#287) a file uri read back from the action list is untrusted -> save only the kept file's name and build the uri with `device.keptUri(name)` (null for any other name) before PUT or delete
- 2026-12-15 [mobile] (#287) the iOS documents path can change after an app update or restore -> never save an absolute file uri; save the name and build the uri from the folder at use time
- 2026-12-15 [mobile] (#287) an outbox item that answers "wait" forever holds its job's close -> cap it with a saved try count (`MAX_PHOTO_WAITS`), then mark it not sent
- 2026-12-15 [mobile] (#287) Storage answers 400/403 to an expired signed PUT link -> treat as `unreachable` (fresh link next round), not a refusal
- 2026-12-15 [agents] (#287) an item-builder fix phase tried `git commit --no-verify` to commit red tests alone (auto mode blocked it) -> red tests go in with the green code in one commit; tell every subagent never to use --no-verify
- 2026-12-15 [web] (#291) Moving page state into the URL search silently drops "reset on business change" rules that lived in `useState` -> when state moves to the URL, carry its reset rules too (render-time "counts as none" plus a `replace: true` navigate in an effect)
- 2026-12-15 [web] (#291) Page tests that change the business with `open()` remount the page and cannot catch a missing reset -> fake `useBusinesses` as a small `useSyncExternalStore` store and change it on the mounted page
- 2026-12-15 [git] (#298) `git merge origin/pre-develop` refuses while the red tests sit uncommitted and touch a file pre-develop also changed (`openapi.yaml`) -> commit the red tests with the code first, then merge
- 2026-12-15 [web] (#301) `t()` prints `{count}` as a raw number (`1204`) because `count` also picks the plural form -> to show "1,204", put the formatted number in its own slot (`{jobs}`) and still pass `count` as a number
- 2026-12-15 [api] (#299) the request log (`platform/http/context.ts`) writes every 5xx at `error`, so a 5xx already logged in the application showed twice -> throw `AppError({ reported: true })` (no `cause`); handler and request log then write one warn line, no second error or report
- 2026-12-15 [testing] (#299) comparing two 5xx error bodies with `toEqual` fails on the per-request `requestId` -> compare with `requestId: expect.any(String)`
- 2026-12-15 [db] (#300) `scripts/db-test.sh` needs pgTAP in the local Postgres (`pnpm test:db` runs only the API db tests) -> install `postgresql-16-pgtap`, `pg_ctlcluster 16 main start`, run `PGHOST=/var/run/postgresql bash scripts/db-test.sh`
- 2026-12-15 [db] (#300) `jovi.skip_pgtap=on` on the database applies all migrations without the tests -> use it to inspect the catalog (indexes) before writing a spec
- 2026-12-15 [db] (#300) migration versions must be unique and sort after every open PR's migrations -> list them with `gh api repos/<owner>/<repo>/pulls/<n>/files` per open PR
- 2026-12-15 [api] (#302) Supabase issues the session inside `POST /verify`, so a failed verify may still have made one -> mark errors from the issue step on (`sessionMayExist`) and never undo a claim after it
- 2026-12-15 [web] (#306) TanStack `useMutation().reset()` clears `isPending` while the request still runs, so a reset used to drop a banner can unlock a second run -> guard `reset()` with `isPending` and match a mutation's `variables` to the view before showing its result
- 2026-12-15 [web] (#307) an `import type` from `hooks/use-x.ts` into the feature's plain `.ts` made a depcruise `no-circular` (api -> logic -> hook -> api) -> give pure logic its own small input type, never import hook types into it
- 2026-12-15 [web] (#307) TanStack keeps `status: "error"` while a refetch after an error runs, so `isLoadingError || isRefetchError` still hides held data during Try again -> use `failed && !isFetching` for the error view and show loading meanwhile
- 2026-12-15 [web] (#311) `insightsState` returns `offline`/`stale` before `empty`, so a held empty answer loses the empty flag -> pass a separate `empty` prop (from the answer) to the panel, as `ArchivePanel` does
- 2026-12-15 [web] (#312) one more branch in `useInsights` hit Biome's cognitive complexity max (15) -> move a hook's reset/state block into a small local hook in the same file (`useBusinessReset`) instead of growing the main hook
- 2026-12-15 [web] (#313) the raw hex color check (`css-variables.test.ts`) also flags `#150` or `#1043` in comments of web source, so job numbers and issue refs in web comments trip it -> write "issue 150" and build numbers with `t("...", { number })` or a test helper, never a literal
- 2026-12-15 [tooling] (#313) `prettier --write` on spec markdown fights Biome's list indent and the pre-push `verify:changed` refuses it -> format markdown with `pnpm exec biome check --write`, not prettier
- 2026-12-15 [api] (#277) a DB-only test named after a migration (outbox-cleanup.db.test.ts) failed `pnpm structure`: x.db.test.ts needs x.ts next to it -> name SQL-only DB tests after the platform file they belong to (outbox.db.test.ts)
- 2026-12-15 [api] (#296) making a field required on jobSchema breaks job fixtures in every module that reads jobs through jobRow (dispatch, ledger, messaging) -> grep job fixtures in all modules before scoping
- 2026-12-15 [ci] (#297) PR CI tests the merge with pre-develop, so "passes locally" can mean pre-develop moved -> merge origin/pre-develop before hunting a CI-only failure
- 2026-12-15 [git] (#292) commitlint has no `files` scope -> use `api` for files module commits
- 2026-12-15 [contract] (#308) a required field added to an existing route's answer fails typecheck at the spec step -> add it with the red tests
- 2026-12-15 [database] (#292, #296) another lane merged a later migration version while our PR waited, so ours sorted before it -> list pre-develop migrations right before merging and rename unmerged ones to sort last
- 2026-12-15 [database] (#309) an audit.log insert row lists every column in changed_columns, nulls too -> a test that counts writes of one column filters on action `<table>.update`
- 2026-12-15 [contract] (#309) `z.email().trim()` checks before it trims -> trim and lower case first, then `.pipe(z.email().max(254))`
- 2026-12-15 [database] (#309) a definer save function answered the whole customer to a tech without customer.view -> a writer's answer is gated by the read permission, like the readers
- 2026-12-15 [api] (#320) the spec said `defineQueueKind({ name, action, payload })` but the red tests use `defineQueueKind(name, { action, schema })` -> build to the tests and fix shape.md in the same PR
- 2026-12-15 [api] (#320) an optional dep forwarded from a test helper (`handlerLimitMs: options.handlerLimitMs`) fails typecheck under exactOptionalPropertyTypes -> type such deps `x?: T | undefined`
- 2026-12-15 [git] (#319) commitlint header max is 72 chars, the `[bNNN]` tag counts -> keep the subject short before the tag
- 2026-12-15 [web] (#315) `useMutationState` with `select: (m) => m` never renders again: the mutation object is the same reference, so its deep-equal check sees no change -> select a copy (`{ id: m.mutationId, state: m.state }`), and read runs for the current key from `getMutationCache().findAll` in render so a key change is never one render late
- 2026-12-15 [api] (#321) Biome's cognitive complexity limit (15) trips when one more `if`/`&&` lands in an application function that already has a closure and an outcome switch -> move the new step into a small module-level helper (`placeOf` in edit-job.ts) instead of nesting it
- 2026-12-15 [api] (#321) a rate limiter shared by several route files must be made once in `jobs.routes.ts` and passed to each mount; a limiter made inside a mount function is per route -> pass the `RateLimiter` as a mount parameter (`createAddressLimiter`)
- 2026-12-15 [api] (#321) adding a required dep to an application factory breaks its existing unit tests at typecheck -> add a tiny stub (`noPlace`) to those tests in the same change; the route tests cover the real behavior
- 2026-12-15 [mobile] (#326) a TanStack mutation keeps its variables in the cache after the sheet closes -> for personal input (cancel reason) use a plain flow object in a ref, dropped on close
- 2026-12-15 [mobile] (#326) adding sheet state to BusinessBoard pushed it over Biome cognitive complexity 15 -> put the sheets and their hooks in a small sibling component (BoardJobActions) that takes the picked job
- 2026-12-15 [mobile] (#326) iOS drops a Modal opened in the same tick another closes -> open the second sheet from the first Modal's `onDismiss` (iOS only; Android opens it right away), and disable close and Keep while a send is in flight
- 2026-12-15 [mobile] (#336) a pure helper a second feature needs (reread-on-front rule) cannot come through the shell door under vitest: the door pulls in expo (`__DEV__ is not defined`) -> keep the tiny rule self-contained in the feature's pure file, or move it down to a level with no expo imports
- 2026-12-15 [web] (#341) `scripts/check-structure.mjs` refuses `x.dom.test.tsx` unless `x.ts(x)` sits in the same folder -> name the dom test after the hook or component it drives (e.g. `hooks/use-assign.dom.test.tsx`)
- 2026-12-15 [web] (#341) the raw hex color test fails on `#333` in a comment (an issue number) -> write "issue 333" in web `src/` comments
- 2026-12-15 [web] (#341) TanStack keeps old `data` after a failed refetch -> show list rows only when `isSuccess`, so a 403 or 404 shows no old names
- 2026-12-15 [web] (#341) a `change.isPending` guard reads the last render, so two presses in one tick both send -> guard one-call mutations with a ref set before `mutate` and cleared in `onSettled`
- 2026-12-15 [web] (#341) hiding business-tied state while the business differs brings it back on A→B→A -> clear it when the business changes
- 2026-12-15 [db] (#346) a plpgsql parameter named like a column (`month`) is ambiguous inside `insert ... on conflict` -> add `#variable_conflict use_column` and qualify the parameter
- 2026-12-15 [db] (#346) drift between a summary table and live sums: `union all` the summary rows with the negated live rows, `group by` the key, `having` sums `<> 0` -> no full join, null keys compare equal
- 2026-12-15 [db] (#346) triggers that take several advisory locks must take them in a fixed (business, month) order, or two opposite moves deadlock
- 2026-12-15 [agents] (#346) `check-structure` refuses `x.db.test.ts` with no `x.ts` next to it, and Biome checks markdown tables in new spec files at pre-push -> name db tests after an existing source file and run biome format on new spec .md before committing
- 2026-12-15 [web] (B103) B103's last blocker B119 (invite SMS) is V1 by ADR 0020 and B112 is merged -> B103 is ready; web invites give the link to copy, SMS waits for V1
- 2026-12-18 [design] `scripts/design-export.py` deletes and rebuilds `design/components/` every run -> when you export only a few sections, also export the design system sections, or `git checkout design/components` and copy `components` back into `manifest.json` from the old one
- 2026-12-18 [design] the sync reads a section's intro from the second text node's _layer name_, not its characters -> name Figma text layers after their full text
- 2026-12-18 [agents] long notes in `backlog.md` cells re-pad the whole table (hundreds of changed lines, merge conflicts with lane books PRs) -> keep cell text within the current column width
- 2026-12-18 [database] (B246) on a real local Supabase the `postgres` user is not a superuser, so the API's `set local role jovi_api` failed ("permission denied to set role") while the plain-Postgres test harness passed -> `pnpm local:db` grants `jovi_api` to `postgres` after start
- 2026-12-18 [web] (B246) the API sends no CORS headers, so the web on :5173 could not call it (OPTIONS 401) -> the Vite dev server forwards `/v1`; hosting (B107) must serve the API on the web's origin or add CORS
- 2026-12-18 [database] (B246) Supabase CLI 3.x writes `supabase/config.jsonc`, and GoTrue answers `phone_provider_disabled` to test phone codes unless an SMS provider is enabled -> placeholder Twilio values; test numbers never reach it
- 2026-12-18 [db] (B221, #348) two open PRs each did `create or replace` of `platform.clean_outbox_and_queue()` (#347 added `dropped`, #348 the 30-day deletes); the later-sorting migration silently drops the other side -> on merge, rename the PR's migrations past the newest on pre-develop and carry every merged behaviour into the new body, with a test for each
- 2026-12-15 [db] (#347) `claim_queue` answers `setof platform.queue`, so adding a column changes its row shape; the worker's zod parse drops unknown keys, so no TS change was needed -> check `claimedRow` when altering `platform.queue`
- 2026-12-15 [db] (#347) a new final queue state is missed by `clean_outbox_and_queue()` (it deletes `done` only) -> extend the cleanup when adding a final state
- 2026-12-15 [test] (#347) B140 lock-timing db tests time out when several clones share one Postgres -> rerun the file alone before calling it a regression
- 2026-12-18 [test] (#347) in pgTAP, `f() || (select col ...)` in one statement reads the row from the statement's snapshot, before `f()`'s update -> run the call in its own statement (temp table) before reading the row
- 2026-12-18 [db] (#347) a new FK column or swapped check on an existing table must still follow `not valid` + own validate migration, and its index goes in its own migration -> reviewers flagged both
- 2026-12-15 [db] (#348) `pnpm test:db` failed 2 tests in `dispatch.routes.db.test.ts` once while other clones shared the same Postgres; alone and on rerun it passed -> rerun the file alone before chasing a red db test on a shared Postgres
- 2026-12-18 [git] (#350) commitlint `header-max-length` is 72 and the `[bNNN]` tag counts -> count the whole header before committing
- 2026-12-18 [db] (#361) a pgTAP helper that reads a table by name fails under `set local role jovi_api` (no table grant) -> resolve ids as the owner (`reset role`) before switching to the caller
- 2026-12-18 [db] (#363) A job moves back to `new` only inside `jobs.take_back` (the mark `jobs.taking_back`, asked in `jobs.check_status_move`, B843); a new backwards move (offered -> new) widens that check and reuses the door, not `is_legal_move` -> keep every backwards move behind the one door
- 2026-12-18 [db] (#363) pgTAP ids built from `pg_temp.id(s)` must be hex; job names like `p1` fail as uuid -> name test jobs `c1`, `d1`
- 2026-12-18 [db] (#363) a new security definer function granted to `jovi_api` must be added to the allowlist in `supabase/tests/business_isolation.sql`, which `pnpm verify` does not run -> run `scripts/db-test.sh` before pushing SQL
- 2026-12-18 [db] (#364) a pgTAP test that changes a closed job's amount hits `jobs.lock_closed_money` -> open the mark with `platform.open_mark('jobs.correcting', <job id>)` and close it with `platform.close_mark` (B843) instead of calling the full correction
- 2026-12-18 [api] (#364) `REQUEST_DELIVER_MAX = 5` is now copied in seven use cases -> move it to `platform/outbox` as one constant in a small refactor
- 2026-12-18 [db] a pgTAP check that reads a table not yet made aborts the whole file at parse time -> read it through a `pg_temp` helper with `execute` so a red run fails each test instead
- 2026-12-18 [api] the minted `TokenPair` has no user id -> keep the user id from `ensurePhoneUser` next to the session when a later step needs it (login log)
- 2026-12-18 [db] Two parallel items picked the same migration timestamp (`20261218190000`, #369) -> list open PRs' migration files right before the first push of a migration, not only at claim time
- 2026-12-18 [db] a new function granted to `jovi_api` fails `business_isolation.sql` test 9 (the full list of granted functions) until it is added there -> add the function to that list in the same commit as the migration
- 2026-12-18 [web] TanStack Query keeps a query that is still fetching even with `gcTime` 0, so a DOM test whose fake never resolves stays loading after close and reopen -> in tests, resolve a held promise by hand instead of reopening the drawer
- 2026-12-18 [mobile] The centered warning dialog now has three copies (OverlapDialog, SettleDialog, SignOutDialog) -> next dialog: add a `Dialog` to `@jovi/ui` (needs Figma node, story, baseline) and switch all three
- 2026-12-18 [web] the no-raw-hex test in `css-variables.test.ts` flags job numbers like "#1047" in any web file (comments and tests too) -> use 5-digit job numbers ("#10047") in web code and tests
- 2026-12-18 [web] `check-structure` needs a test file next to a source of the same name -> put a page-level dom test of a new component next to that component (`components/MemberDrawer.dom.test.tsx`)
- 2026-12-18 [web] no route reads the business default percent; the member drawer reads it from a member with `techPercent` null -> add `defaultTechPercent` to a read route when Settings on web is built
- 2026-12-18 [db] a plpgsql loop variable named like a column (`job_id`) makes `o.job_id = job_id` ambiguous and the whole call errors -> name loop variables `one_<thing>`
- 2026-12-18 [db] pgTAP fixture ids built from text must stay hex (`'o1'` is not a uuid digit) -> use `c1`, `d1`, `e1`...
- 2026-12-18 [git] a title of exactly the backlog wording plus `[bNNN]` went over commitlint's 72 chars (74) -> count the header before the first commit, the hook rejects it locally
- 2026-12-18 [db] pgTAP ids built by string concat must stay hex (`'0000' || 'k1'` is not a uuid) -> use job keys like `c1`, `d1`
- 2026-12-18 [web] A source comment like "Edan #237" fails the raw hex color check (`styles/css-variables.test.ts`) -> write "issue 237" in comments under `apps/web/src`
- 2026-12-18 [web] TanStack Query `invalidateQueries` does not refetch a query that is still fetching with no data (it dedupes) -> in DOM tests that count reloads after a save, answer the query instead of leaving it pending
- 2026-12-18 [web] `pnpm structure` needs a source file next to each test, so a page-level DOM test of a hook goes beside the hook (`hooks/use-x.dom.test.tsx`), not in `pages/`
- TanStack `useMutation` callbacks run with the state of the render that called `mutate`; read anything that can change before the answer (which drawer is open) from a ref.
- 2026-12-18 [mobile] a feature door that exports components can't load in vitest (react-native parse error) -> keep query-key helpers in the feature's pure `.ts` file, test them there, and wire the cross-feature reread in the component
- 2026-12-18 [db] pgTAP: Postgres may reorder `and` terms inside one `ok(...)`, so a read ran before the login call it checks -> run writes in their own statements (insert results into a temp table) before the check reads them
- 2026-12-18 [api] Phone and web still log in with Supabase OTP, not `/auth/sms-codes/verify` -> login features built on the API route (B229 log, B262 device alert) reach users only after B152; say so in the spec's Out of scope
- 2026-12-18 [api] (#388) `createInMemoryAuditLog` masks every `after` value as "changed" (as the DB does) -> to check an audit count in route tests, wrap `audit.record` with a spy and check `changedColumns` on the log
- 2026-12-18 [web] (#388) a DOM test that sends `offline` leaves TanStack's global `onlineManager` offline for the rest of the file -> send `online` in `afterEach`
- 2026-12-18 [web] (#388, #389) an issue ref like `#220` or a job number like `#1852` in any apps/web file trips the raw hex color test (`css-variables.test.ts`) -> write "issue 220" and five digit numbers (#11852) in `apps/web/src`
- 2026-12-18 [db] (#388) `audit.record_export` checks only membership and writes table `jobs.jobs` -> a new export kind gets its own audit door that checks its right (e.g. `export.run`) live with `platform.can` and names its own table; call it before building the file
- 2026-12-18 [repo] (#388) `check-structure` needs a source file with the same name next to every test -> test-writer names tests after the file the builder will add, and specs list that file
- 2026-12-18 [db] (#390) an open PR took a migration version after the first check missed it in mixed output -> list each open PR's migration files on their own line before picking a version, and check again just before the commit
- 2026-12-18 [ci] (run d5ad5a4c) CI jobs and local pushes failed on github.com network errors (exit 128, RPC failed, 503) -> rerun failed jobs / retry the push; it is not the code
- 2026-12-18 [git] (#393) commitlint `header-max-length` is 72 and the ` [bNNN]` tag counts -> keep the subject before the tag under ~64 characters
- 2026-12-18 [restore] (#394) re-erase after a restore writes audit rows, so `audit.log` in the copy outgrows the manifest -> any step that writes after restore must name its tables in `MAY_GROW` in `restore-check.mjs`
- 2026-12-18 [tests] (#394) `concat_ws` turns a boolean into `t`, not `true` -> cast with `::text` when a test compares the text
- 2026-12-18 [api] (#395) adding a required field to `PushMessage` breaks exact `push.sent` toEqual checks in other modules' route tests (jobs, dispatch) -> grep `sent).toEqual` across modules when changing a port's message shape
- 2026-12-18 [web] (#391) a team-page test mapped call ids from `query`/`body` only, so a new path-param route read as "not A" -> id checks over api calls should read `params` too
- 2026-12-18 [design] (#399) a design README note ("same reasons as the phone prompt") disagreed with its approved picture -> follow the picture, record the choice in the spec, keep the words in `en.ts`
- 2026-12-18 [web] (#399) one more footer action and permission flag tripped Biome's cognitive complexity limit in `JobDrawer`/`useJobs` -> put footer actions in a small helper and read the business's actions once
- 2026-12-18 [web] (#399) a hint inside a radio's `<label>` changes its accessible name -> keep the hint outside the label
- 2026-12-18 [web] (#400) hand-made page fakes of `MonthBreakdowns` missed new B192 fields and broke 30 unrelated tests -> when a contract answer grows, grep the route id in `*.test.tsx` and update every fake, or build fakes from one typed helper
- 2026-12-18 [web] (#400) "the last N h2s" broke when another card rendered below -> find titles relative to a known neighbor, not the page end
- 2026-12-18 [api] (#402) A rule checked inside a repo transaction (`decide` callback) can refuse by returning a refusal value; the repo throws its `Refused` so the key claim rolls back -> reuse this for new in-transaction checks instead of a second read
- 2026-12-18 [database] (#404) send_offers reopens only `taken` offers -> close offers as `taken` (not `canceled`) when they should be re-offerable later
- 2026-12-18 [database] (#404) turning off closes offers before unassigning -> a racing accept is caught by the unassign; keep that order in any future `disable_member` copy
- 2026-12-18 [web] (#407) the spec and red tests named a route (`/insights/archive`) that does not exist; the archive page is `/insights/history` -> when a spec links to a page, grep `apps/web/src/routes` for its path before writing tests
- 2026-12-18 [web] (#407) a page dom test that stubs `HTMLAnchorElement.prototype.click` for downloads also kills in-app links, and without `LinkProvider` an `AppLink` is a plain `<a>` -> wrap the root route in `LinkProvider` with the router's `Link` and only catch clicks on anchors with `download`
- 2026-12-18 [api] (#407) `MonthNumbers.businessProfitCents` is nullable (not only average and cancel rate) -> null-guard every money cell built from month numbers
- 2026-12-18 [docs] (#411) spec markdown is formatted by Biome, so a hand-edited spec (ticking tasks.md) fails `pnpm lint` -> run `pnpm exec biome check --write agent-os/specs/<folder>` after editing a spec folder
- 2026-12-18 [db] (#411) `pnpm test:db` is the API's vitest db suite, not pgTAP, and fails as root -> run pgTAP with `su postgres -c "cd <clone> && scripts/db-test.sh <files>"`
- 2026-12-18 [web] (#412) `JobsPage` renders both under a router and bare in older page tests; `useSearch` throws without a router -> split on `useRouter({ warn: false })` and give the bare page no URL state
- 2026-12-18 [db] (#412) adding args to a granted SQL function breaks older pgTAP calls and grant checks by signature -> give new args `default null` and update the signature strings in `job_search.sql` and `business_isolation.sql`
- 2026-12-18 [db] (#412) breakdowns group renamed job types under the newest id, but an exact `job_type_id = any(...)` filter misses older versions -> expand job type ids to every version (`jobs.latest_job_types`) wherever a list must match a breakdown
- 2026-12-19 [db] (#413) pgTAP `results_eq` comparing `pg_proc.proconfig` (text[], "C" collation) to a literal array fails with "could not determine which collation" -> compare inside the query (`p.proconfig = array['search_path=""']`) and check a boolean
- 2026-12-19 [api] (#413) one use case whose read and audit door both raise 42501 can't be split by a route wrapper (404 vs 403) -> map the read's `permission_denied` to null in the use case, let the door's stay 403
- 2026-12-19 [test] (#413) a fake db that matches `text.includes("settlement_export")` also catches `record_settlement_export` -> match the full name with its schema (`analytics.settlement_export`)
- 2026-12-19 [db] (#414) A new column on `ledger.entries` breaks the exact-key and personal-column lists in `close_job.sql` (audit) and `ledger_line_labels.sql` (entry keys) -> grep `supabase/tests` for `'tech_id'],` and `audit.columns` lists when adding a column, and update them in the red step
- 2026-12-19 [api] (#414) `settledJob` in `job-correct.routes.db.test.ts` closes the week, so `listLedgerEntries` no longer lists the job line -> expect only the lines after the settlement there
- 2026-12-19 [shared] (#414) A new required body field breaks contract tests that parse bodies without it (`packages/shared/src/contract/jobs.test.ts`) and use-case fixtures (`correct-amount.test.ts`) -> the red step should add the field to every existing body fixture
- 2026-12-19 [api/messaging] (#415) the unsubscribe token has a random iv, so two sends of one email differ; a retry with the same idempotency key must carry the same body -> keyed customer emails use `makeStableUnsubscribeToken` (iv = HMAC of the content); receipts (B126) should too
- 2026-12-18 [api/messaging] (#415) reviewers flagged `makeStableUnsubscribeToken` as untested and unspecced: a random-iv token passes every test that checks only the idempotency key -> when a send carries an idempotency key, test that two sends have the same text and html (run it against a random-iv stub to see it fail), and put the stable-token decision in shape.md
- 2026-12-18 [db] (#415) `jobs.job_events.occurred_at` can tie (one instant or a time given by hand), so "a newer event" by time is not exact -> order job events by `seq` (insert order, added in B128)
- 2026-12-19 [api] (#415) adding one more port to `createApp` pushed it over Biome's complexity limit -> ports are built in `vendorPorts(deps, db)`; add new ones there
- 2026-12-19 [db] (#415) an outbox event from a status change needs no change to `jobs.move_status`: an `after insert` trigger on `jobs.job_events` (`when (new.to_status = ...)`) writes it in the same transaction and covers every way into the status
- 2026-12-19 [db] (#416) a door that sorts text lines with the null line last fits one `jsonb_agg(... order by x is null, revenue desc, x collate "C")`; no CTE ranks needed -> reach for ordered aggregates before `row_number()` for simple lists
- 2026-12-19 [api] (#416) two repos needed the same `camelKeys`: moved it to `analytics/adapters/db/camel-keys.ts` -> a new jsonb-answer repo in analytics imports it, never copies it
- 2026-12-18 [structure] (#420) a `*.db.test.ts` needs a source file of the same name in its folder, and `application/` tests may not import `integrations/` -> put a flow db test next to its repo (`adapters/db/<x>.repo.db.test.ts`); here `receipt.repo.ts` split out of `email.repo.ts`
- 2026-12-18 [pgTAP] (#420) fixture jobs that share one customer share its email: a `save_customer_email` on one job changes every other job's answer -> give the job that saves an email its own customer row
- 2026-12-18 [messaging] (#420, moved in B148) the sealed link token code now lives in `apps/api/src/platform/sealed-token.ts` (key label per kind) -> a new customer link kind adds a label, never a new cipher; keep the `jovi-email-link-v1` labels or old unsubscribe links break
- 2026-12-19 [api] (#421) platform modules are single files (`platform/outbox.ts`), not folders with an index.ts -> backlog rows should name the file
- 2026-12-19 [ci] (#421) PR title over 72 chars fails spec-and-tests; editing the title does not re-run CI (pull_request has no edited trigger) -> fix the title, then push a real commit
- 2026-12-19 [design] (#418) screen designs carry weekdays from the year they were drawn ("Fri, Dec 12" is 2025) -> test words with a weekday must use a date that is that weekday in the test's year
- 2026-12-19 [mobile] (#418) the app has no `src/platform`; shared phone helpers (export share sheet) live on the `features/shell` door, imported type-only from pure `.ts` files so vitest never loads native modules
- 2026-12-19 [ui] (#419) react-native-web leaves `I18nManager.isRTL` undefined, so `x !== I18nManager.isRTL` is true on web for x=false -> compare with `Boolean(I18nManager.isRTL)`
- 2026-12-19 [ui] (#419) `test:visual --update-snapshots` keeps an old baseline when the change is under `maxDiffPixelRatio` 0.01 -> use `--update-snapshots=all` for a new or small story; local Chrome: `PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/google-chrome`
- 2026-12-19 [mobile] (#419) every async button press gets a ref guard plus the view's `saving` flag into `Button loading` (AI review flags double taps), tested at the view level
- 2026-12-19 [testing] (#426, #429) the structure check fails a test file with no source file or `index.ts` next to it -> put removal red tests in the touched source's test file, and repo-wide guard tests in a folder with a door (`features/shell/`)
- 2026-12-19 [db-tests] (#427) the definer allow list in `business_isolation.sql` is compared sorted -> add a new entry in alphabetical order
- 2026-12-19 [db-tests] (#427) a pgTAP expected value selected from `jobs.jobs` after `set local role jovi_api` fails with 42501 -> compute it as root before switching role
- 2026-12-19 [ui] (#427, #429) `@jovi/ui` `Button` has no outline variant (designs use it; `tinted` stands in); a story can't show several `Modal`s -> give the component an `inline` prop; with `exactOptionalPropertyTypes` pass `x === true` into optional booleans
- 2026-12-19 [autopilot] (#419) claude[bot] can repeat a stale "task 6 open / draft" verdict after the fix is pushed -> post a short comment with the evidence (tasks.md line, verify, reviewers) and re-add `ai-review`
- 2026-12-19 [db] (#424) `audit.capture_change` stores the row's `id` as `row_id` (not null) and `audit_log.sql` refuses an audited table without a uuid `id`; the red test listed `messaging.review_requests` columns without one -> an audited table always gets `id uuid primary key`, and its natural key is a `unique` that leads with `business_id`
- 2026-12-19 [db] (#424) `jobs.job_events.occurred_at` is a later clock time than `jobs.jobs.closed_at` (`now()`), so a done-event trigger that copies the event time is not the close time -> read `closed_at` from the job (the event comes from the job's after update trigger, so it is set)
- 2026-12-19 [db] (#424) `on_the_way_email.sql` checks "every other trigger on `jobs.job_events`" by an exclude list; each new done-event trigger must be added there (B127 `plan_review_request`)
- 2026-12-19 [db] (#424) pre-develop got `20261219100000` while this branch was open, so the pinned `20261219096000` was renamed to `20261219101000` (learning of 2026-12-14 again)
- 2026-12-19 [api] (#424) the "rejected / not_allowed is not retried" check was copied in three listeners -> now one `notRetriedReason` in `application/customer-email.ts`; new email listeners use it
- 2026-12-19 [db] (#425) A self-service exit (leave) that soft deletes the membership makes the retry check easy: no live row plus an ended row in that business answers the first answer again -> reuse this shape for idempotent "end my own X" functions
- 2026-12-19 [db] (#425) Moving a shared rule (B117 session end) into a door granted to no one, and replacing the old caller with a whole copy, kept every old turn-off test green with no edits -> move shared blocks out to a door before the second caller copies them
- 2026-12-19 [ci] (#425) the db job can fail on apt 403 from packages.microsoft.com (runner flake) -> re-run failed jobs, no code change
- 2026-12-19 [structure] (#432) a red route test named after the feature (`job-tech-share.routes.test.ts`) fails `pnpm structure` (no matching source file) only at green -> test-writer adds new route tests to the existing `<route>.routes.test.ts`, in their own `describe` when fixtures differ
- 2026-12-19 [ui] (#434) a new Storybook baseline made locally wrapped a title on one line, CI's wider font wrapped it on two -> for a new story, take CI's `*-actual.png` from the visual job artifact after checking it renders right
- 2026-12-19 [api] (#435) Hono `compress` reads the size from `Content-Length`, which `c.json` does not set, so its `threshold` did nothing -> `gzipJson` measures JSON first; any size rule on a Hono response needs `Content-Length` set
- 2026-12-19 [api] (#435) a revalidate read holding people's details used `private, no-cache`, so the browser kept it on disk -> use `revalidate: "no-store"` for those reads (no browser 304 there, by choice)
- 2026-12-19 [testing] (#436) a red test that makes an input field required broke older tests' input helpers -> test-writer updates shared fixtures when adding a required field
- 2026-12-19 [db] (#438) audit.record masks every `after` key with no audit.columns row (an export's count is stored as "changed") -> test export doors on the keys or `"changed"`, never the count's value
- 2026-12-19 [db] (#439) a new column on an audited table fails audit_log.sql until it is listed in audit.columns -> add the audit.columns insert in the same migration
- 2026-12-19 [db] (#439) a new check on messaging.notifications makes older tests that insert raw rows fail with 23514 before 23505 -> update those inserts to fill the new column
- 2026-12-19 [database] (#440) a plpgsql parameter named like a column makes `on conflict (cols)` ambiguous (42702) -> name the unique constraint and use `on conflict on constraint <name>`
- 2026-12-19 [testing] (#440) a db test named after a route file that doesn't exist fails `pnpm structure`, and `application/` tests can't import integrations -> name route db tests after an existing `*.routes.ts`
- 2026-12-19 [db] (#442) adding fields to a read backed by a definer function (e.g. `jobs.job_detail`) always needs a `create or replace` migration -> plan that migration in the spec, copy the newest definition and keep its grants
- 2026-12-19 [db] (#442) a new `jovi_api` definer function fails `business_isolation.sql` (the API role's function list) until it is listed there -> add it in the same commit
- 2026-12-19 [testing] (#446) widening a contract read (a new `email` key on the work view contact) breaks older db tests that assert exact keys -> grep `Object.keys(` in `*.db.test.ts` for that read and assert the new key's value instead
- 2026-12-19 [db] (#447) A pgTAP fixture written as a bare `select` that returns the text `ok` is read by pg_prove as a TAP line ("Tests out of sequence") -> write fixture results into a temp table, or select a non-text value
- 2026-12-19 [api] (#447) `@node-rs/argon2` exports `Algorithm` as a `const enum`, which is `{}` at run time under isolated modules (vitest, tsx) -> pass the number (2 = Argon2id) cast to the type
- 2026-12-19 [api] (#447) 5xx messages are always hidden, so a contract that says "try again" on a 503 needs `showMessage: true` on that AppError -> use it only for fixed texts, never for a cause or vendor text
- 2026-12-19 [structure] (#447) `x.crypto.test.ts` fails `pnpm structure` because only `.db` and `.dom` test suffixes may share a source name -> put a test that mocks `node:crypto` next to a real source file (here `adapters/crypto/email-code.ts`)
- 2026-12-19 [db] (#447) pre-develop took `20261219180000` while this branch was open -> check `git ls-tree origin/pre-develop supabase/migrations` and open PRs just before pushing, not only at spec time
- 2026-12-19 [boundaries] (#447) a test in `application/` may not import adapters, and one in `adapters/http` may not import `adapters/crypto` -> test a use case with plain stand-ins (hmac, code) in the route test file; `x.timing.test.ts` also fails `pnpm structure`
- 2026-12-19 [api] (#447) "same answer for known and unknown" also means same time: a path that skips the vendor call answers faster -> answer after one fixed time with `sendInFixedTime` (`HIDDEN_SEND_ANSWER_MS`, B468, B510)
- 2026-12-19 [db] (#448) removing a pg_cron job in a migration needs `cron.unschedule(name)`, which the plain-Postgres stub lacked and the exit-plan check counts as a new Supabase-only part (as does reading `cron.job`) -> add it to `supabase-stub.sql`, `supabase-only.json` and `infra/README.md` in the same PR, and guard it with `if exists (select 1 from cron.job where jobname = ...)` because the real `cron.unschedule` fails when the name is missing
- 2026-12-19 [api] (#448) a one-off timed send fits a queue item planned in the event's trigger (SQL inserts into `platform.queue` directly, with no requester and no `queue_kinds` row) better than a pg_cron sweep plus a partial index -> use the queue for new timed sends; keep pg_cron for recurring scans
- 2026-12-19 [db] (#451) a new not null column filled by a trigger breaks every seed that turns triggers off (`session_replication_role = replica`, `disable trigger user`) -> grep for those and set the column in each seed, in the same PR
- 2026-12-19 [db] (#451) `pnpm test:db` as root fails on peer auth; `su postgres` fails writing `node_modules/.vite-temp` -> `chmod 777` that folder and run `./node_modules/.bin/vitest run --config vitest.db.config.ts` as postgres with `TEST_DATABASE_URL=postgres:///postgres?host=/var/run/postgresql`
- 2026-12-19 [api] (#451) adding a required field to `jobSchema` touches every fake job row in ~25 test files -> add it with a short script that inserts after each `stuck:` line
- 2026-12-19 [web] (#455) Length chips copied from the phone keep local "Other open" state -> key the component by the job type id so a stale typed length never shows over a reset draft
- 2026-12-19 [web] (#455) adding a field to a draft kept in sessionStorage -> default it in `asDraft` (`?? null`) so drafts saved before the change still load
- 2026-12-19 [db-tests] (#456) `concat_ws`, `format` and `||` print a boolean as `t`/`f`, but `bool::text` gives `true`/`false` -> cast with `::text` (or expect `t`) when a pgTAP text compare holds a boolean
- 2026-12-19 [db] (#453) `on conflict (col)` inside a plpgsql function whose parameter has the same name fails as ambiguous at run time, not at create -> use `on conflict on constraint <name>` and cover the function with a test that calls it
- 2026-12-19 [db] (#453) `audit.log.business_id` was NOT NULL, so a change that belongs to no business (a person's own login) had nowhere to go -> such rows use `business_id` null through one definer (`identity.audit_login_change`); never a made-up business id
- 2026-12-19 [db] (#453) Two migrations on different branches got the same version `20261219190000` (#455 merged first) -> before pushing, compare the full version prefix with `origin/pre-develop`, not just the order, and bump yours
- 2026-12-19 [db] (#453) Hiding one column of a client-readable table (`identity.users.username`) needs the table grant replaced by column grants; a column `revoke` under a table grant does nothing
- 2026-12-19 [api] (#453) A lockout that counts first and records after the slow hash lets parallel tries pass the limit -> take the try row under an advisory lock before the compare and forget it when the password is right
- 2026-12-19 [web] (#459) a feature calling `getApi()` from `features/auth` loops through `api.ts` (no-circular) -> auth uses `createWebApi` from `src/web-api.ts` (no auth import) for public routes
- 2026-12-19 [web] (#459) `"error" in step` is true for any step type with an `error: null` field -> tell step results apart by a field only one side has (`"step" in next`)
- 2026-12-19 [web] (#459) happy-dom's `element.style` is not iterable -> read it with `style.length` and `style.item(i)`
- 2026-12-19 [web] (#459) with `webStayLoggedIn` on, page open already calls the cookie refresh -> tests for "no remembered session" filter `webSessionCalls()` to the `/auth/web-session` start call
- 2026-12-19 [design] (#460) the Login & security designs are SMS era and don't fit ADR 0020 -> check a design's date against ADR 0020 before building login screens
- 2026-12-19 [mobile] (#460) a plain .ts TanStack query in a feature couldn't throw `ApiFailure` without importing the auth door (which loads expo modules in vitest) -> `ApiFailure`/`valueOrThrow` now live in `@jovi/shared` (web copy folds in with B279)
- 2026-12-19 [ui] (#460) `TextField` had no way to show a red border without a note (one message for two fields) -> use its new `invalid` prop
- 2026-12-19 [web] (#462) supabase-js `stopAutoRefresh()` called right after `createClient` is undone: its async start up adds the `visibilitychange` refresh later -> `await auth.initialize()` before `stopAutoRefresh()`
- 2026-12-19 [web] (#465) adding a `localStorage` value broke B134's "never localStorage" DOM asserts (`local.length` 0) -> assert the exact allowed keys (`["jovi.device-id"]`), not an empty store
- 2026-12-19 [structure] (#466) a repo-wide source-scan test like `apps/web/src/shared-api-failure.test.ts` fails `pnpm structure` (no source file next to it) -> put it in an existing `x.test.ts` next to `x.ts` (here `apps/web/src/api.test.ts`)
- 2026-12-19 [api] (#463) the B37 lockout took a row per typed name, so email and username each got 5 tries -> use one lock key per account (`hmac("account", userId)`), so each try still adds one row
- 2026-12-19 [api] (#463) `vitest run <file>.db.test.ts` says "No test files found" because the default config skips db tests -> run it with `--config vitest.db.config.ts`
- 2026-12-19 [db] (#463) `create or replace function` with the same signature keeps its grants -> a hardened function needs no new grant lines or `business_isolation.sql` edit
- 2026-12-19 [db] (#464) root has no Postgres role in the cloud image -> run DB tests as `su postgres -c "PGHOST=/var/run/postgresql scripts/db-test.sh <files>"` (throwaway DB, safe beside other runs); never `chmod -R` the clone for it (#468 flipped 3470 file modes)
- 2026-12-19 [tooling] (#464) `gh pr list` / `gh pr diff` fail here (GraphQL blocked) -> check open PRs for migration clashes with `gh api repos/<o>/<r>/pulls` and `pulls/<n>/files`
- 2026-12-19 [db] (#468) `clear_auth_phone` was dropped in B132, so nothing clears the auth phone or phone login when a person is removed -> any flow that removes a person must clear them itself
- 2026-12-19 [db] (#468) a new definer granted to `jovi_api` goes into the API-callable list in `business_isolation.sql`, a new identity table into `tables_are` in `identity_schema.sql` -> name both in the spec's Touches
- 2026-12-19 [testing] (#468) "nothing else changes" checks broke on side effects of other steps (take back writes a job event, B117 ends sessions) -> think through side effects before writing such checks
- 2026-12-19 [web] (#470) `createBusiness` takes the business from the token's claims, not the DB -> refresh the session before PATCH business phone, and hold the setup page until it finishes
- 2026-12-19 [web] (#470) `businessesFromToken` answers `{}` for a new owner and for an unreadable token alike -> use shared `isReadableToken` to tell setup from "use the phone app" (fail closed)
- 2026-12-19 [web] (#470) auth importing `features/ui` (e.g. `AppLink`) makes a cycle (`ui/business-day` -> `api.ts` -> auth) -> bare auth pages use a plain `<a>`
- 2026-12-19 [web] (#470) a hex-looking issue ref like `(#472)` in a comment fails the raw hex color test -> write "issue 472" in web `src`
- 2026-12-19 [db] (#477) A column default runs as the inserting role, so a function used as a default needs execute granted to every inserting role (platform revokes it from public) -> grant authenticated, service_role, jovi_api with the function
- 2026-12-19 [shared] (#477) `@jovi/shared` builds with lib ES2023 only (no DOM/Node types), so `globalThis.crypto` must be read by shape, and React Native has no global crypto -> pass expo-crypto `getRandomBytes` from the phone hook
- 2026-12-19 [docs] (#479) `npx prettier` reformats spec lists against biome -> format spec markdown with `pnpm exec biome format --write` only
- 2026-12-19 [tests] (#479) old fixtures gave a "no tech" row a tech id with a null name -> once "id set + null name" means a removed person, a "no tech" fixture sets `techId: null` too, and a named row carries its id
- 2026-12-19 [tests] (#479) red tests only covered new files; older tests still asserted "Former tech" -> when a spec renames a word, grep the old word across all tests (incl. `*.dom.test.tsx`) and API exports before the build
- 2026-12-19 [mobile] (#484) `listBalances` returns only techs with ledger entries, so "no row" does not mean a removed person -> derive names from a loaded row only, never from a missing one
- 2026-12-19 [db] (#487) the AI review asked twice whether service_role can run old definer doors; `has_function_privilege('service_role', ...)` on a fresh `scripts/db-test.sh` database answers it in one run -> pin service_role in the function's pgTAP privilege check instead of arguing
- 2026-12-19 [web] (#482) setup step 1 renders outside a router in its own test, so it can't call `useNavigate` -> the root route passes `onDone` (navigate) to `SetUpBusinessPage`; the hook awaits it before releasing the setup hold, so no home flash
- 2026-12-19 [web] (#490) moving a function down to `features/ui` silently skips a test's `vi.mock("../api")` of the old file (the real call runs) -> mock the new door partially: `vi.mock("../../ui", async (real) => ({ ...(await real()), fn }))`
- 2026-12-19 [web-tests] (#495) `src/features/setup/job-types.dom.test.tsx` failed 34 of 34 once under full `pnpm verify` load (waitFor timeouts), passed alone and on the next run -> replaced 2026-12-22 (#648): the first test paid for loading the router; import it at the top of the file
- 2026-12-19 [api] (#498) a spec said "read under RLS with the caller's token, no migration", but `db.asCaller` runs as `jovi_api`, which has no table grants (ADR 0014) -> any new API read needs a definer function granted to `jovi_api` (plus a line in `business_isolation.sql`); say so in `shape.md` at spec time
- 2026-12-19 [api] (#498) the record-checks scan finds a handler's end only at a two-space `});`, so a one-line arrow handler in `mountRoute` fails with "end of handler was not found" -> always write a block body
- 2026-12-19 [db-tests] (#498) `pnpm test:db` as root failed with `role "root" does not exist` on a fresh sandbox -> `sudo -u postgres createuser -s root` once, then `TEST_DATABASE_URL=postgres:///postgres?host=/var/run/postgresql`
- 2026-12-19 [mobile] (#498) a row that opens a sheet must do nothing while its data loads, else the hidden sheet opens by itself when data arrives -> give the tap helper a `loading` case
- 2026-12-19 [db] (#475) `now()` is the transaction start, so comparing an erase time with a membership's `created_at` races a join that commits mid-erase -> also check live state (`deleted_at is null`) and have every function that changes a person's memberships lock them `order by m.id for update` first (join_invite does now)
- 2026-12-19 [db] (#475) pgTAP asserts read the DB as the last step left it, and a `jobs.jobs` insert writes a job event with no person -> save mid-step state in a temp table; check names only on events that have a person
- 2026-12-20 [api] (#403) `dispatch.routes.test.ts` "capped measure ... no lat or lng" failed once under full `pnpm verify` load and passed 3/3 alone; its regex `40\.69` may match a timing number -> re-run first; if it repeats, make the regex match coordinates only
- 2026-12-20 [db] (#403) pgTAP fixture ids built as `'...174' || tag` must use hex tags only (`ek1` is not a uuid) -> pick tags from 0-9a-f
- 2026-12-20 [db] (#475, #403) PRs held for a needs-edan answer go stale: their migrations sort before ones merged since -> on resume, merge pre-develop in and `git mv` migrations past the newest one before merging
- 2026-12-20 [db] (#507) a plpgsql parameter named like a column (`day`) made `on conflict (business_id, day)` fail with 42702 -> use `on conflict on constraint <name>` when a parameter shares a column name
- 2026-12-20 [tests] (#507) the red step added a new table's function to `business_isolation.sql` but no fixture rows, so its "every business table has rows of A and B" check failed in green -> test-writer adds A and B fixture rows for each new business table in the red step
- 2026-12-20 [db] (#509) adding a key to a definer function's jsonb answer (close_view, close_peek, job_percent_peek) breaks old pgTAP tests that compare the whole object and API fakes parsed by strict zod -> grep `supabase/tests` and the API fakes for the function's other keys and add the new key in the same PR
- 2026-12-20 [contract] (#509) a new `revalidate` route trips the pinned lists in `packages/shared/src/contract/route.test.ts` and `openapi.test.ts` (B179) -> add the route id there when the contract marks it `revalidate`
- 2026-12-20 [specs] (#509) an acceptance money line named only the split cut ("business $96") while the business share also holds the parts it paid back ($136) -> write business shares as the full `businessShareCents`, with the split part in brackets
- 2026-12-20 [db] (#509) a new owner-only column on a table members read directly (`grant select ... to authenticated` + a member policy) leaks to every token -> revoke the table grant and grant the old columns (like `identity.users`), and name the column in the `business_isolation.sql` "whole rows" check's owner-only list
- 2026-12-20 [db] (#509) `pg_temp` functions created while `set local role jovi_api` is on belong to jovi_api, so a `security definer` helper meant to read as the database owner gets 42501 -> create such helpers after `as_owner()`
- 2026-12-20 [autopilot] (#510) a queued worker that needs to write Storage needs the Supabase secret key, which rls.md and ADR 0015 limit to named adapters -> check rls.md before planning a new secret-key use and ask Edan in the spec phase, not after the build
- 2026-12-20 [web] (#511) a code comment "Edan #282" failed the raw hex color test (`#282` reads as a color) -> write "issue 282" in web source, never `#<3 or 6 hex digits>`
- 2026-12-20 [web] (#512) a `*.dom.test.tsx` named for a behavior (`new-owner-home.dom.test.tsx`) fails `pnpm structure` (no source file next to it) -> name a DOM test after the file it drives (`dashboard-page.dom.test.tsx`)
- 2026-12-20 [web] (#512) a test that greps feature sources for `"<word>"` also matches a doc comment quoting the word -> never quote on-screen words in comments
- 2026-12-20 [web] (#513) a `Dialog` rendered inside a `Drawer` gets its Escape keydown bubbled to the drawer, which closes too -> mount drawer popups beside the `Drawer` (as `CancelDialog`, `PartsConfirmDialog`), not inside its body
- 2026-12-20 [web] (#513) `useMutation`'s `onError(error, variables)` gives the sent record, so a refusal can open a confirm for exactly what was sent -> use the variables, not a ref, for the refused values
- 2026-12-20 [web] (#513) Biome's complexity limit (15) is easy to hit in big hooks like `useCorrection` -> move branching view values into small helpers outside the hook
- 2026-12-20 [git] (#526) CI commitlint reads the PR title from the event, so editing a bad title and re-running the job fails again; `backlog` is not a scope (docs-only rows use `docs(agents)`) -> check the PR title (lower case, known scope) before opening
- 2026-12-20 [mobile] (#520) a test writer imported another feature's internal file and `pnpm boundaries` failed the test file -> red tests import only `@jovi/shared`, `@jovi/ui` or their own feature
- 2026-12-20 [mobile] (#520) a "never says locked" check ran over typed values and the fixture password "red-truck-locks-77" matched -> keep fixtures free of the words a negative check looks for
- 2026-12-20 [ui] (#520) a new story needs a baseline PNG: `pnpm exec playwright install chromium-headless-shell`, then `pnpm test:visual --update-snapshots -g <story>` works in the cloud container
- 2026-12-20 [mobile] (#520) a module-level memory draft holding a password outlived sign out (the next person got it pre-filled) -> any in-memory store with personal data registers `onSignOut` and also watches the session (a 401 skips the sign out steps)
- 2026-12-20 [mobile] (#520) a UI piece two features use (`CodeBoxes`) moves down to `@jovi/ui` with a story and baseline, never through another feature's door
- 2026-12-20 [mobile] (#520) "clear when the screen closes" in a `useEffect` cleanup fires on a dev StrictMode double mount -> use the navigation `beforeRemove` event
- 2026-12-20 [api] (#523) a paid vendor call guarded only by `assertCan` on token claims slips past permissions.md (B29) -> a use case that calls a billed vendor takes a `rights.check` port backed by a definer `check_*` function and calls it first; test claims-allow + live-deny with no vendor call
- 2026-12-20 [db] (#523) a new check over a column that already has data aborts the migration on any old row -> add it `not valid`, backfill or clean in the same migration, then `validate constraint`
- 2026-12-20 [api] (#523) a limiter shared across modules lives in `platform/rate-limit.ts` (same name = same counter), not exported sideways from one module
- 2026-12-20 [db] (#523) changing a definer function's arguments means `drop` + `create` and updating its signature in `business_isolation.sql` and the feature's pgTAP in the same PR; the drop needs API and migration deployed together
- 2026-12-20 [web] (#522, #524, 4th time this day) `css-variables.test.ts` reads any `#` plus 3-8 hex chars in `apps/web/src` as a raw color, so "PR #516", "#397", "#525" in comments or test names fail it -> write "PR 516" / "issue 397" in web source; now in apps/web/AGENTS.md
- 2026-12-20 [web] (#522) a job drawer card shown by status should take the detail's status when ready (else the row's), so a 409 reload hides it as soon as the detail says closed -> pass `detail.job.status ?? row.status` to the hook
- 2026-12-20 [web] (#524) a DOM test fixture that builds its row inside `api.search` gets a new id each read, so the drawer closes after any `["jobs"]` invalidation -> build the row once outside the search fake
- 2026-12-20 [api] (#524) `pnpm test:db` as root needs a root superuser role (`createuser -s root` as postgres); a `user=` url param is refused by peer auth -> run `createuser -s $USER` once
- 2026-12-20 [api] (#510) an `application/*.test.ts` may not import `integrations/*` fakes (boundaries `hex-application-does-not-touch-adapters`) -> use small same-shaped fakes in the test, or put the test under `adapters/`
- 2026-12-20 [test] (#510) a fake that builds its stored row inside the call (`created_at: ago(5)`) gives a new timestamp each call and "same answer again" tests flake -> build the fake's stored row once per setup
- 2026-12-20 [db] (#510) adding a key to `messaging.notifications_page` rows breaks older pgTAP tests that compare whole rows -> add the key only on the rows it is about, or update those tests in the same PR
- 2026-12-20 [db] (#510) a queue handler that writes an audit row before a retryable step duplicates rows on retry -> key the audit row on the item's own id under an advisory lock (`audit.record_queued_jobs_export`)
- 2026-12-20 [db] (#510) a finish function the API shows as given up after N minutes must refuse a late finish too -> same give-up time in the finishing SQL, with a test and a comment naming the shared constant
- 2026-12-20 [db] (#510) `business_isolation.sql` test 9 compares a sorted array of jovi_api definer functions -> insert a new one alphabetically
- 2026-12-20 [db] (#510) queue items have no park hook, so a parked item leaves its module row unfinished with whatever personal data it holds -> add a give-up sweep (pg_cron) for such rows
- 2026-12-20 [docs] (#516) `prettier --write` on spec markdown indents list continuations 5 spaces, Biome wants 6 and pre-push fails -> format spec `.md` with `pnpm exec biome format --write`, never prettier
- 2026-12-20 [web] (#516) the team drawer's action checks need the shown business's own actions, not any business's -> `useTeam` returns `actions` for the shown business and hooks take them as an argument (B282 `canErase`)
- 2026-12-20 [web] (#530) words moved down to `features/ui` kept a feature key (`newJob.priceRange`) -> rename the i18n key to `ui.*` in the same move (`ui.priceRange`)
- 2026-12-20 [db] (#530) `pnpm test:db` fails at config load without `TEST_DATABASE_URL` -> set it to `postgres:///postgres?host=/var/run/postgresql` for a local superuser run
- 2026-12-20 [ci] (#516) `visual` failed on `playwright install --with-deps` with an apt 403 from packages.microsoft.com: runner flake -> `rerun-failed-jobs`, no code change
- 2026-12-20 [infra] the first dev applies failed after the DB password version was saved, and each run makes a new ephemeral password, so Supabase got a different password than Secret Manager -> after a failed first apply, bump `supabase_password_version` in that env's tfvars
- 2026-12-20 [tooling] (#537) prettier and biome indent markdown list continuations differently -> format spec .md files with biome format --write, not prettier
- 2026-12-20 [mobile] (#540) a plain .ts file can't value-import another feature's door when that door exports a screen: vitest (node) fails parsing React Native -> put shared pure helpers behind a door with no screens (`features/job-time`)
- 2026-12-20 [web] (#540) a job number like "#1047" in web source or tests trips the raw hex color guard (`css-variables.test.ts`) -> build it with a `jobNumber(n)` helper
- 2026-12-20 [web] (#540) dom tests find the Tech busy dialog by its words; when the drawer also says "is busy then", render the `Dialog` inside the `Drawer` children
- 2026-12-20 [api] (#540) adding fields to a detail answer breaks older exact-equality route tests -> grep for `toEqual({ job:` in route tests when a red step adds fields
- 2026-12-20 [mobile] (#540) an overlap outcome must carry the sent start (`at`): both apps read the calendar of the time sent, never the saved one
- 2026-12-21 [web] DOM text tests grep the hook and page source for the shown words, comments included -> name UI words only through `t()` keys, also in comments
- 2026-12-21 [ci] full `pnpm verify` timed out unrelated DOM and API tests (5 s) under turbo's parallel load; they pass alone -> rerun the failing package before chasing a timeout
- 2026-12-21 [contract] `revalidate: "no-store"` also adds ETag/304, which the B179 guard tests allow on four cheap reads only -> a plain `get` route already answers `no-store`; leave `revalidate` off unless the spec asks for ETag
- 2026-12-21 [web] a new page read needs every DOM test fake of that page to answer it (unknown route = 404 hides the page) -> grep the feature's `*.dom.test.tsx` fakes when adding a read
- 2026-12-21 [web] setQueryData from a mutation can't show "ready but no link" -> return the outcome from mutationFn and pass it to the view function
- 2026-12-21 [tests] red tests named after no source file fail `pnpm structure` -> name a dom test after its page or hook file, or put a cross-page test next to the `index.ts` door
- 2026-12-21 [mobile] `t()` puts a param in with `String(value)`, so `{count}` shows 2480 -> pass a formatted param next to `count` (count picks the plural)
- 2026-12-21 [mobile] adding a method to a shell port broke every test fake typed as the whole port -> take `Pick<Port, ...>` of only the methods a function uses
- 2026-12-21 [ui] a new `@jovi/ui` story variant changes its visual baseline -> plan one extra CI round and take the CI `*-actual.png` as the baseline
- 2026-12-21 [testing] the B294 DB test used a fixed business zone and failed CI `db` every day from 19:00 Chicago (01:00 UTC) to local midnight -> a test that plans by local time picks its zone from the current time, or passes a fixed clock (#555)
- 2026-12-21 [agents] the pre-push hook refuses a red-tests-only push, so test-writer's commit stays local -> the build phase builds on the local red commit (no reset to origin) and pushes red plus green together
- 2026-12-21 [analytics] instant and queued exports share `jobsExportFile` -> `max` is a required parameter (instant `EXPORT_INSTANT_MAX_JOBS`, queue `EXPORT_MAX_JOBS`) so no caller gets a limit by default
- 2026-12-21 [mobile/tests] a "switches business" test that only sends under A proves nothing -> rewrite the saved list so entries name B while bodies name A, then check the round sends nothing (fails without `sameBusiness`)
- 2026-12-21 [deps] `pnpm install` with pnpm 10.28.0 here drops every `libc:` line in `pnpm-lock.yaml` -> after adding one package, restore pre-develop's lockfile, add only that package's entries, check with `pnpm install --frozen-lockfile`
- 2026-12-21 [mobile] the picker's raw cache copy may hold GPS EXIF and `PhotoDevice.remove` won't touch it -> `PhotoPicker.discard` deletes it after keeping
- 2026-12-21 [mobile] a hook's unmount cleanup sees only the state before an async pick finished -> track `shown` in a ref and clean the pick's result when the screen is gone
- 2026-12-21 [mobile] Biome cognitive complexity (max 15) trips on screens with many steps -> put a step's extra UI inside its step component, not as more ternaries in the screen
- 2026-12-21 [mobile] a file guard reading `>\s*[A-Za-z][^<{]*<` as raw JSX text trips on inline arrows like `onPress={() => router.back()}` -> use block-body handlers in guarded screens
- 2026-12-21 [git] a pre-push `verify:changed` can fail once and pass on a plain retry -> retry once before hunting for a cause; never `--no-verify`
- 2026-12-21 [db] pgTAP fixtures can't read `identity.invites` as `jovi_api` -> look ids up as the owner into a temp table first, grant select on it, then switch role
- 2026-12-21 [db] `join_invite` needs a live `identity.users` row (B38), so the db harness `signUp` makes one -> sign-up-shaped test helpers must match the real sign up (B132)
- 2026-12-21 [api] adding a field to a contract schema breaks every `satisfies <Type>` fixture and red tests miss some -> grep for an existing field of the schema to find all fixtures
- 2026-12-21 [web] the count and the instant export are two reads, so a list can grow past 2,000 between them -> treat the instant 422 `export_too_large` of a job list as "queue it", never as a banner (B312)
- 2026-12-21 [db] a pgTAP count by primary key can never fail -> count by what the line protects (live users by login phone; 20261219183100 dropped the unique phone index) (B313)
- 2026-12-21 [db] local pgTAP setup needs `apt-get update` before installing postgresql-16-pgtap
- 2026-12-21 [infra] the hosted web needs the `__Host-` session cookie and `/v1` on its own origin, and the API sends no CORS -> the API image serves the web build and answers `/config.json` from its env (ADR 0021); a public value only GitHub env vars hold can be read from a past workflow log's `env:` block (B107)
- 2026-12-21 [infra] Terraform changing Cloud Run env makes a new revision of the running image, and Cloud Run checks the caller may read it -> the tf-apply SA needs reader on the shared registry (bootstrap); and a deploy can land before its Terraform apply, so new required env must not crash startup (B107)
- 2026-12-21 [structure] red tests named after the feature (`settle-up-day.routes.test.ts`, `pages/settle-up-day.dom.test.tsx`) fail `pnpm structure` only at green (see #432) -> test-writer adds route tests to the existing `<route>.routes.test.ts` and names db/dom tests after an existing source file
- 2026-12-21 [api] an answer field computed from the clock (`nextOn`) breaks db tests that compare the whole business with the real clock -> fake the Date there, or match the date by pattern
- 2026-12-21 [mobile] a pure `.ts` file (history.ts) and its test import a feature door that also exports a screen -> in the door, `require` the screen inside a wrapper component (`past-job/index.ts`), so vitest never loads React Native
- 2026-12-21 [web] a job number like `#1042` in a comment trips the raw hex color guard (`css-variables.test.ts`) -> never write `#` plus 3-8 hex digits in apps/web source, even in comments
- 2026-12-21 [db] a new `jovi_api` function fails `business_isolation.sql` test 9 (granted function list) until it is added there -> add the signature next to its schema's lines in the same PR
- 2026-12-21 [web] happy-dom's `click()` does not focus the button, so an overlay that gives focus back to "what had it" lands on the drawer -> focus the opener in its onClick before opening
- 2026-12-21 [db] `audit.capture_change` names every update `<table>.update` -> for a table with two kinds of update, trigger on insert or delete only and call `audit.record` with its own action in the definer function (files.business_logos: `files.logo.set`, `files.logo.remove`)
- 2026-12-21 [db] adding a key to a messaging SQL answer breaks the exact-match pgTAP tests in receipt_email, on_the_way_email, review_request_email and email_suppressions -> update their expected json in the same PR
- 2026-12-21 [db] "one ready row per business" with a row lock on the new row only lets two finishes race into the unique index (500) -> take a per-business advisory lock first (`files.finish_logo`, B148)
- 2026-12-21 [tests] red pgTAP files had non-hex uuid tags (`l01`) and a wrong plan count -> run `scripts/db-test.sh <file>` on the red step before handing over
- 2026-12-21 [mobile] a pure `.ts` that imports another feature's door pulls React Native into vitest when that door exports screens eagerly -> make the door require screens on first render (past-job, owner-job pattern)
- 2026-12-21 [db] a new jovi_api function fails `business_isolation.sql` test 9 until it is added to that file's function grant list -> add it in the same PR as the migration
- 2026-12-21 [mobile] even `100 - techPercent` on the phone is business logic the AI review flags -> answer every percent and amount the screen shows from the API
- 2026-12-21 [mobile] a second screen reading the same route can share a query key only if its `queryFn` stores the same shape (`historyMonths`, `myBusinesses`) -> reuse the key with the identical answer, or pick a new key
- 2026-12-21 [mobile] a link into a shared screen from a person with two roles (tech in A, owner of B) must carry the business and side (`side=mine`) -> the screen can't guess the role from permissions alone (B317 review blocker)
- 2026-12-21 [specs] a new required field on an existing answer can't be committed in the spec phase (typecheck of the mapper and fixtures fails in the commit hook) -> say so in `shape.md`; `test-writer` adds the field with the red tests and runs `pnpm contract`
- 2026-12-21 [db-tests] a bare `select pg_temp.run(...)` fixture in a pgTAP file prints `ok`, which prove reads as a test line -> prefix the printed value (`select 'fixture: ' || ...`) or use a function returning void
- 2026-12-21 [db-tests] a new table with `business_id` fails `business_isolation.sql` test 1 until it gets A and B fixture rows -> add a dynamic insert block next to the table's area when adding the table
- 2026-12-21 [mobile] the Expo account slug is `jovi.app` (with a dot), not `jovi-app`; a wrong `owner` in app.json makes every `eas env:*` command refuse the project
- 2026-12-21 [infra] `google_billing_budget` with `projects/<project id>` shows a change on every plan, because Google returns the project number -> use `google_project.env[key].number`
- 2026-12-21 [auth] Hosted Supabase Auth (GoTrue) stores a random bcrypt hash in `auth.users.encrypted_password` for every new user, so B37's refuse trigger broke every hosted sign-up (local pgTAP inserted '' and never saw it) -> blank it on insert; read Supabase Logs > Postgres for the real error behind "Database error creating new user". Trigger EXECUTE rights are checked at CREATE TRIGGER, not when it fires.
- 2026-12-21 [infra] The new dev Supabase project (us-east-1) never got the custom access token hook, which was switched on by hand in the old one: tokens carried no businesses and the first owner save answered 403 no_business -> Terraform's supabase_settings now turns the hook on, and the dev smoke check fails (not warns) when it is off.
- 2026-12-21 [infra] The Maps key lived only in GitHub env `dev`, but the hosted API reads secrets from Secret Manager, so dev address autocomplete silently used the fake adapter -> `google-maps-api-key` is a Secret Manager container now; dev's was made by hand and adopted with a Terraform `import` block.
- 2026-12-21 [db] changing a definer function's return columns breaks pgTAP helpers that alias its columns by position (`with ordinality as s(a, b, n)`) and the jovi_api function list in `business_isolation.sql` -> grep `supabase/tests` for the function name and update aliases and the allow list with the migration
- 2026-12-21 [db] a definer that updates a table whose audit trigger covers only insert/delete must call `audit.record` per changed row itself (B318 `mark_logos_removed`) -> check the table's trigger events before adding an update definer
- 2026-12-21 [files] not fixed: a pending logo finished at the very moment the nightly cleanup marks it (started over 1 day ago) can race; upload links last 2 h so it is unlikely -> revisit if `finish_logo` ever allows late finishes
- 2026-12-22 [design] Figma v4 colors live in the "Jovi v4 / Color" variables and screens bind to them, so a palette change (Ledger v4.4) is a value edit in place, not a redraw -> change variable values, keep names, and tell threads drawing on v4 components
- 2026-12-22 [deps] `pnpm add -w` with pnpm 10.28 strips the `libc:` lines dependabot's pnpm wrote into pnpm-lock.yaml (~50 lines of noise) -> for a root tool, reuse a package's existing dependency (`createRequire` from that package) or ask before taking the churn
- 2026-12-22 [web] Tailwind v4 puts `@theme` vars in `@layer theme`, and the web's unlayered `src/styles/tokens.css` beats it (same `--color-ink` name, old value wins) -> when `theme.css` lands, replace `tokens.css` names, don't keep both
- 2026-12-22 [mobile] Adding Reanimated 4 / worklets via `expo install` makes pnpm auto-install `@react-native/metro-config` 0.89.0 against RN 0.88.2, and `@expo/ui` / TrueSheet pull `react-dom` 19.3.1 (wants react ^19.3.1) -> pin `@react-native/metro-config` to the RN version and keep react and react-dom equal when B338+ add them
- 2026-12-22 [mobile] With the `expo-font` config plugin's plain font list, the Android font family is the file name (`Inter_400Regular`); `android.fonts[].fontDefinitions` gives one family (`Inter`) with weights instead (B339) -> use `fontDefinitions` and `fontFamily: "Inter"` + `fontWeight`
- 2026-12-22 [web] Web LCP on `/login` is 6.6 s under the mobile preset because the whole app is one 305 KB gzip chunk -> route code splitting is the cheapest LCP win for the move
- 2026-12-22 [ci] A test that runs `git diff origin/pre-develop...HEAD` breaks in CI's shallow checkout and on every later branch -> check "this PR touches no X" at review time (spec-verifier), not in `pnpm test`
- 2026-12-22 [mobile] expo-font 58's config plugin takes `android.fonts: [{ fontFamily, fontDefinitions: [{ path, weight }] }]` and writes one XML font family registered with `ReactFontManager`, so Android can use `fontFamily: "Inter"` + `fontWeight` -> use that form, not the plain file list
- 2026-12-22 [web] the web's `--font-family` was `"Geist"` with no font file and no fallback, so every browser showed its default serif -> a font var always ends in a system stack (`fonts.ts` `fontStack`)
- 2026-12-22 [deps] `pnpm add` with pnpm 10.28 also drops dependabot's `libc:` lines and two `bufferutil`/`utf-8-validate` lines -> keep only the added hunks: insert them into the old lockfile by old line number (a script; `git apply --unidiff-zero` and `patch` fuzz misplace hunks, once under the wrong importer), check each hunk's importer, then `pnpm install --frozen-lockfile`
- 2026-12-22 [web] `job-types.dom.test.tsx` ("Continue saves the business") hit the 5 s timeout once under `pnpm verify` on 4 cores and passed alone and on the rerun -> flaky under load, watch it
- 2026-12-22 [ui] Lucide keeps old names as alias files (`icons/triangle-alert` only re-exports `triangle-exclamation-point`), so a bundle check by icon name sees the canonical name -> map the canonical file in `packages/ui/src/icons/names.ts`
- 2026-12-22 [ui] react-native-svg 15.16's web build imports `@react-native/assets-registry/registry`, which RN 0.88 no longer ships, so Storybook's build failed -> alias it to `react-native-web/dist/modules/AssetRegistry` in `.storybook/main.ts`
- 2026-12-22 [ui] Swapping every icon passed the Playwright visual test (`maxDiffPixelRatio: 0.01` on a full-page phone shot), and `--update-snapshots` (mode `changed`) rewrote nothing -> for an intended look change use `--update-snapshots=all -g "<story id>"` and look at the new pictures
- 2026-12-22 [mobile] Metro does not tree-shake a package root import -> import vendor icons per file; `expo export --platform ios --source-maps` lists the bundled `sources`, which shows what ships and that a native module (react-native-svg) has one copy
- 2026-12-22 [deps] after `pnpm add`, re-inserting each dropped `libc:` line by package key into the new lockfile was simpler than diff surgery; pnpm also flipped `@vitest/coverage-v8`'s vitest `@types/node` peer -> revert that line too, then `pnpm install --frozen-lockfile`
- 2026-12-22 [design] spec colours read from PNG pixels were one gray step off for text/secondary and tertiary -> take token values from the Figma variable export (`get_variable_defs`), use PNGs only for what it does not list
- 2026-12-22 [deps] adding a workspace package with pnpm 10.28.0 again dropped every `libc:` line and re-resolved one vitest snapshot -> restore the lockfile and add only the importer blocks, check with `pnpm install --frozen-lockfile`
- 2026-12-22 [docs] `prettier --write` on spec markdown fought Biome on list indents (pre-push failed) -> format markdown with `pnpm format` (Biome) only
- 2026-12-22 [boundaries] dependency-cruiser shows a package the importer cannot resolve (`@jovi/shared`, `react` not in its deps) as the bare name, not a `node_modules/` path -> forbid `^@jovi/` and `^react` too, not only `node_modules/...`
- 2026-12-22 [api] `business-places.routes.test.ts` "Places answers 403" failed once in a full `pnpm verify` (log matched `/403/`), then passed 3 of 3 -> look at what random value can hold "403" (ids, durations) and anchor the regex
- 2026-12-22 [web] Tailwind v4 auto-scans the Vite root, so the app's words (i18n, tests) make unused classes -> import utilities with `source(none)` and `@source` only the folders that use classes
- 2026-12-22 [web] tailwind-merge reads a custom `text-<name>` font size as a color and drops it next to `text-text-primary` -> extend its `theme.text` / `theme.radius` with the token names (`cn.ts` does, a test pins theme.css names)
- 2026-12-22 [lint] Biome GritQL template text node is `JsTemplateChunkElement` (not `TemplateChunkElement`), and an unknown node name only says "Failed to compile the Grit plugin" -> bisect plugins one by one; `register_diagnostic(..., severity="warn")` works for ratchet rules
- 2026-12-22 [lint] `pnpm lint` now prints the 450 inline-style warnings first -> `pnpm exec biome check . --diagnostic-level=error` to read errors only
- 2026-12-22 [deps] a workspace package with a `react-native` peer pulls RN into the web install -> mark the peer optional (`peerDependenciesMeta`) when the package has a web door
- 2026-12-22 [deps] the libc restore must touch only new lockfile entries: some old ones (`@node-rs/argon2-linux-*`) never had `libc:` -> diff against the old lockfile, not the registry
- 2026-12-22 [structure] a `*.test.ts` needs a same-name source or an `index.ts` next to it -> add tests to the existing file (`css-variables.test.ts`), not a new name
- 2026-12-22 [db] pgTAP `concat_ws` / `concat` print booleans as `t` / `f`, not `true` -> expect `t` in text rows, or compare booleans as columns
- 2026-12-22 [db] a pgTAP file that runs many deletes up front and asserts at the end reads the final state, not the state after the step -> snapshot what a line needs in a temp table right after its step
- 2026-12-22 [db] a self-service erase writes job events with the person as actor (the unassign of their accepted job) -> tests on "their events lose GPS" count points, not events
- 2026-12-22 [db] widening `audit.log`'s `log_business_or_own_login` check (new own-account action) is drop + add `not valid`, then validate in its own migration -> same pattern as B37
- 2026-12-22 [db] a delete and its "can I delete" read that check blocks separately drift (review of #618: read said yes, delete said started_job) -> the write calls the read's function and refuses on its answer, one rule
- 2026-12-22 [db] an early return on "already deleted" skipped the idempotent cleanup -> make each cleanup step write only what is left (guarded updates), so a retry runs them all and still writes nothing when clean
- 2026-12-22 [db] erasing a person missed `identity.invites` rows (used, replaced, other businesses) that keep name and phone -> search every table with a personal column in `audit.columns` when erasing a person
- 2026-12-22 [db] "sole owner" must check the caller's own membership is active too, not only the co-owners' -> `bool_or(m.active and ...)`
- 2026-12-22 [db] adding a new block (any started job in a closing business) broke older fixtures that reach the success path -> end those fixture rows (cancel) right after the lines that need them
- 2026-12-22 [agents] spec markdown formatted with prettier fails the push hook: Biome formats `.md` (list indent) -> run `biome check --write` on spec files, not prettier
- 2026-12-22 [api-tests] the red route test sent non-UUID Idempotency-Keys ("K"), filtered logs by `level` (the logger writes `severity`) and passed `supportEmail: undefined` into a defaulted option (the default won) -> red tests through createApp: UUID keys, `severity === "ERROR"`, `null` for "not set"
- 2026-12-22 [api-tests] a fake outbox that splices claimed rows never retries a failed one -> put the row back on `event_failed` (state pending) so a retry test can pass
- 2026-12-22 [db] a new business table still needs the audit trigger plus `audit.columns`, fixture rows in `business_isolation.sql` and its definer functions in that file's jovi_api list, even when the spec says "no audit row, no new line" -> shape-spec should list them for every new table
- 2026-12-22 [db] `identity.member_name` ignores `memberships.deleted_at` (only erases) -> for "no name once removed" use the new door `identity.live_member_name`
- 2026-12-22 [api] (review) an idempotent, rate limited route took the rate limit before the key replay and the live membership check, so a retry of the 5th send got 429 and a removed member spent the business count -> order: assertMember, live membership, key replay (a repeat spends nothing), then rate limits; a `check` that claims the key and rolls back keeps it in one module
- 2026-12-22 [api] (review) a business name or other stored text put in an email subject (a header) can hold CR/LF; the email port does not refuse it -> make subjects one line (control runs to one space) in the listener
- 2026-12-22 [contract] (review) "no control characters" regexes covered C0 and DEL only -> include C1 `\x80-\x9f` too
- 2026-12-22 [api] application code may not import `integrations/`, so an email retry rule was copied per module -> shared `notRetriedReason` now lives in `platform/email-failure.ts`
- 2026-12-22 [web-tests] `job-types.dom.test.tsx` timed out again in the pre-push `verify:changed` and once more in a full `pnpm verify` (fourth time) and passed alone -> raise that file's waitFor timeout in a small chore PR
- 2026-12-22 [db] (review) a new table with personal columns (`audit.columns personal`) was not reached by the member erase -> every new personal column needs a step in `identity.erase_member_data` (new migration redefining it) and a pgTAP case through erase_member and delete_my_account
- 2026-12-22 [db] signup is two requests (create_business, then load_trade_pack), so "audit row later than created_at" alone would mark job_types_and_split done at signup -> also skip job_types inserts that carry trade_pack (an edit's copy still counts through its update)
- 2026-12-22 [db] a join or rejoin updates memberships.tech_percent together with active -> a "split saved" check must skip updates that also change active
- 2026-12-22 [testing] a pgTAP helper that swallows every error (`exception when others then return null`) hid a bad id in the red test as a null -> such helpers catch only undefined_table, or the test checks for null explicitly
- 2026-12-22 [api] a contract route with `revalidate` must also join the exact revalidate lists in route.test.ts and openapi.test.ts -> add it there in the spec phase, or leave revalidate out
- 2026-12-22 [ci] on a shared 4-core box (load ~20) `pnpm verify` hit 5 s timeouts in untouched api and web tests -> rerun the failing package alone before chasing them
- 2026-12-22 [testing] one pgTAP transaction has one now(), so a test that runs signup and a later step together cannot tell "at signup" from "after signup" -> backdate created_at (replica mode) between the two, and check that removing the guard makes the test fail
- 2026-12-22 [testing] commitlint header limit is 72 characters including the scope and `[bxxx]` tag -> keep fix headers short
- 2026-12-22 [ui] The v4 theme starts with `--*: initial`, so stock Tailwind scales give no CSS (`font-semibold`, `shadow-sm`), and the unit tests still pass because they only check class names -> use `font-[600]` or a token, and look at the screenshot
- 2026-12-22 [ui] A Base UI Checkbox inside an enclosing `<label>` toggled twice per click in happy-dom -> render it as a native `<button>` (`nativeButton render={<button />}`) with a sibling `<label htmlFor>`, and check Space and arrow keys in real Chromium (happy-dom does not turn Space on a button into a click)
- 2026-12-22 [lint] Biome turns on `noReactNativeRawText` for all of `packages/ui` because the package depends on `react-native`, so web door JSX text failed lint -> there is now an override that turns it off for `packages/ui/src/web/**`
- 2026-12-22 [ui] tsc refused `import "./styles.css"` inside `src/web/*.stories.tsx` (TS2882) but accepted it from `.storybook/preview.tsx` -> load the web stylesheet once in `preview.tsx`
- 2026-12-22 [ui] Locally (system Chrome), 4 phone story baselines differ from CI's on anti-aliasing even with no change -> before blaming a change, run `test:visual --project iphone` on the base commit
- 2026-12-22 [ui] `@tanstack/react-table` latest is v9 (`useTable` + `tableFeatures({rowSelectionFeature, rowPaginationFeature, paginatedRowModel})`), not v8's `useReactTable`; read its shipped `skills/` folder -> check the major before writing table code
- 2026-12-22 [ui] Base UI Dialog popup sets no `aria-modal` (it makes the outside inert) -> add `aria-modal="true"` on modal popups
- 2026-12-22 [ui] Any `overflow-x` scroll also makes the box scroll on y, so a sticky table header can't stick to the page and scroll sideways at once -> table in its own `overflow-auto` box, header sticks there, caller caps the card height
- 2026-12-22 [ui] Auto-layout table columns move a few px between local and CI fonts and fail `visual` (ratio 0.02) -> give story columns fixed `width`
- 2026-12-22 [ui] Table cells are content-box without preflight: `w-12 ps-4` is 64 px wide -> size the checkbox column by its content (`w-6`)
- 2026-12-22 [ui] Locally 4 phone stories fail visual on a clean branch (anti-aliasing) while desktop `web-*` pass -> judge only the stories you changed
- 2026-12-22 [ci] `supabase/tests/erase_member.sql` test 22 (audit rows hold no personal value) failed once on a docs-only PR (#621) and passed on re-run; `apps/web` `job-types.dom.test.tsx` (setup step 1 Continue) hit its 5 s timeout three times in one run -> both are flaky: find the random value or the slow step, don't just re-run
- 2026-12-22 [docs] Biome formats markdown task lists differently from prettier (continuation indent) -> format spec .md files with `pnpm biome check --write`, not prettier
- 2026-12-22 [api] `platform.claim_idempotency_key` raises 42501 for a caller removed after their token was issued, so idempotent routes answered 403 not 404 -> `onceAsCaller` in `platform/idempotency.ts` maps it to not_found (estimates, invoices, close, correct since #700); routes on plain `onceOnly` still answer 403
- 2026-12-22 [db] a row-returning plpgsql helper (`returns jobs.jobs`, `return null` when refused) keeps definer checks in one place; read the composite with `(f(...)).id is null`
- 2026-12-22 [docs] a wider cell in a markdown table makes Biome re-pad the whole table (pre-push fails) -> put new facts in a line under the table
- 2026-12-22 [db] a versioned document whose approval writes the parent (v1 approved while a v2 draft exists) can be approved twice -> under the parent's lock, refuse send, edit, revise and decide once any version is approved
- 2026-12-22 [db] erase lists every personal column, child free text too (estimate line text), not only the parent's note -> when a table marks a column personal in audit.columns, the erase must clear it, with a pgTAP line
- 2026-12-22 [db] SQL that casts jsonb input (`(l ->> 'quantity')::bigint`) answers 22P02/22003 as a 500 -> check jsonb_typeof and ranges in a CASE first and raise 22023
- 2026-12-22 [db] who sees a job's customer was inlined per function -> since B433 ask `jobs.sees_customer`; techs lose the customer at close, no 24 h window
- 2026-12-22 [api] a new `noBusinessCheck` route fails `record-checks.test.ts` (named allow-list), not the route tests -> add the route id with a reason there in the same commit as the route
- 2026-12-22 [db] in a plpgsql function whose parameter has a column's name (`token`), `on conflict (token)` risks an ambiguous name -> use `on conflict on constraint <name>`
- 2026-12-22 [api] Expo answers 200 even when a ticket fails; reading only `DeviceNotRegistered` swallowed other ticket errors -> check every ticket (and the ticket count), forget gone tokens first, then throw without the ticket message
- 2026-12-22 [db] a no-caller definer function granted to `jovi_api` is reachable from `asCaller` too -> refuse when `auth.uid()` is not null and test it as `jovi_api` with claims (now in `rls.md`)
- 2026-12-22 [db] A function that reads a row another function locks `for update` must lock it too (`for share`), in the same order as the other function's locks, else a race slips past or deadlocks -> when you add a lock, list every function that writes under it and put its lock in the same order
- 2026-12-22 [db-tests] A route test file name must be `<area>.routes.db.test.ts` matching an existing route file (`account-race.routes` was refused by folder-structure) -> name race tests after the route file and say so in the spec
- 2026-12-22 [verify] Web dom tests and some API route tests time out at 5 s when parallel autopilot clones push machine load to 15-25 -> rerun the failing file alone (or `vitest --maxWorkers=4`) before treating it as a real failure
- 2026-12-22 [db] The identity.users audit trigger writes one row for each live membership, so a person in no business gets no value row -> a test that expects audit rows for a no-business person must expect none
- 2026-12-22 [db] After the B232 last-business step clears users.phone, an account-wide invite scrub can no longer find invites sent to that phone -> read the phones first; the restore replay runs deleted accounts before member erases
- 2026-12-22 [db] a probe filtered only by `action` can't use a `table_name` index -> add the redundant `table_name in (...)` filter the `case` already implies, then prove the plan in `hot_query_plans.sql`
- 2026-12-22 [tooling] `pg_prove -d` takes a database name, not a `postgres:///` URI (it connects to "HASH(0x...)") -> use `pg_prove -h /var/run/postgresql -d <db>`
- 2026-12-22 [api] Adding a method to the `PushDevices` port broke `push-tokens.routes.test.ts`, whose fake db throws on unknown functions and asserted on `db.calls.at(-1)` -> when a port gains a db call, grep fake dbs that throw on unknown queries, and assert on the named call, not the last one
- 2026-12-22 [db] A new business table without a business-scoped audit trigger fails `audit_log.sql` and `business_isolation.sql` fixtures at once -> add the name to the audit exclusions and A/B fixture rows in the same commit as the migration
- 2026-12-22 [db-tests] The erase "no GPS value" checks matched timestamp seconds (`42.5`) in audit before/after values, so they failed only at some clock times -> strip hh:mm:ss(.frac) before matching value patterns (done in erase_member.sql and delete_my_account.sql)
- 2026-12-22 [ci] `job-types.dom.test.tsx` (B285) times out in CI quality on most runs on 2026-12-22; rerun-failed-jobs passes it sometimes -> fix it under B362, don't keep rerunning
- 2026-12-22 [ci] A hand-written fake API agreed with a wrong guess (`jobs` instead of `items` in the search answer), so the deploy smoke test was green and would have failed on dev -> a script that calls our API also runs against the real routes in a `*.db.test.ts` (`apps/api/src/app.db.test.ts`)
- 2026-12-22 [ci] Two workflows on the same push have no order: Deploy could finish before Database migrate -> chain them as reusable workflows with `needs`; environment secrets reach a called workflow only with `secrets: inherit`
- 2026-12-22 [ui] (#640) a `h-screen` sidebar in a story taller than the story box was cut in the screenshot -> give the story parent a height and the sidebar `max-h-full`
- 2026-12-22 [ui] (#640) Biome refuses `aria-label` on a `span` whose `role` may be undefined -> for a collapsed label keep the word with `sr-only`
- 2026-12-22 [web-tests] (#648) the first test that imports the real router pays for loading every page (1.1 s alone, 5.5 s under load) and hits the 5 s limit -> import the router at the top of the test file
- 2026-12-22 [mobile] (#646) sign out removed the push token only if a save had answered in this app run, so a restart or a lost answer left it on the server -> cleanup at sign out never depends on what this run remembers: work out the key and send the repeat-safe remove
- 2026-12-22 [mobile] (#646) a 401 sign out skips `onBeforeSignOut` and unmounts the tabs -> per-person memory follows `sessionStore`, not a sign-out step or a tabs effect
- 2026-12-22 [mobile] (#646) a notifications test importing `auth/sign-out.ts` passed vitest but failed `pnpm boundaries` -> run `pnpm boundaries` on red tests too
- 2026-12-22 [deps] (#646) `pnpm install` drops `libc:` lines from the lockfile because npm's short metadata has none -> restore pre-develop's lockfile and run `pnpm install --no-frozen-lockfile --config.minimum-release-age=1`
- 2026-12-22 [agents] (#646, #648) `pnpm verify` timed out in one clone while another ran a load test -> never pair a load test with a verify; `TURBO_CONCURRENCY=1` helps
- 2026-12-22 [db] (#654) `select ... for share/update` on a row that does not exist locks nothing, so a "read, then insert if missing" pair still races -> insert `on conflict do nothing` first, then read with the lock and check the state after that read
- 2026-12-22 [db-tests] (#654) with no row to hold, a race gate can hold a row the first call touches after its insert (`inOrderAtRow`); use `for no key update` when a foreign key check must still get through
- 2026-12-22 [api] (#653) a cursor time that passes zod's ISO check can still break Postgres (year 0000, offset +23:59) and answer 500 -> use `cursorTime` from `platform/cursor.ts` in every cursor shape
- 2026-12-22 [testing] (#655) a route db test that opened a pool per person ran out of connections after about 40 tests (slow 500s in the setup of the last tests; one shared pool fixed it, the Postgres error itself was not read) -> share one `openDb` pool per file; open a second one only to test two calls at once
- 2026-12-22 [database] (#655) a frozen-row trigger that lists the frozen columns misses a column added later -> compare `to_jsonb(new) - may_change` with the old row, so a new column is frozen by default (`documents.keep_invoice_frozen`)
- 2026-12-22 [infra] a manifest read before and after a dump fails on a live database (someone always writes) -> hold one snapshot (`pg_export_snapshot`) and read dump and manifest from it
- 2026-12-22 [infra] code that lists our schemas from migration files goes stale in an image built earlier, and a new schema would silently miss its backup -> read the list from the database and leave out the Supabase ones
- 2026-12-22 [infra] GCS keeps deleted objects 7 more days (soft delete) -> count it in every "at most N days" promise
- 2026-12-22 [mobile] (#658) `router.push` from the root layout at a cold start can be undone by the `index` redirect -> wait until `usePathname()` is not "/" and the session is signed in, then push
- 2026-12-22 [api] (#658) a member disabled since their token was made makes the database raise 42501, a 403, where the contract says 404 -> wrap the call in `notMemberIsNotFound` in the route, `assertCan` outside
- 2026-12-22 [api] (#658) `business-places.routes.test.ts` ("Places answers 403") fails now and then: it checks the log has no "403", and a random `requestId` can hold it -> use a fixed request id in that test
- 2026-12-22 [ui] (#662) `--update-snapshots=all` on a local machine also rewrote 13 phone baselines and shifted text with no code change -> keep only the stories you changed, and render the old code locally as a control
- 2026-12-22 [web] (#659) the router's `location` is already the next page while the old page is still on screen, so a guard that reads it mounted the signed-out shell for a moment -> pick by `state.matches`
- 2026-12-22 [web] (#659) after a log out in another tab this tab's `sessionStorage` token still works, so clearing the query client is not enough -> mount no owner page while signed out, and test with a token that still answers
- 2026-12-22 [web] (#659) a refresh on its way can outlive the person who asked -> compare the run (a count of log ins and ends), not the person; a page open is a request on its way too
- 2026-12-22 [web] (#659) a write in steps can leave `getApi()` between them (file PUT, token refresh) -> check `sessionRun` after that step, or the next one carries the next person's token
- 2026-12-22 [web] (#659) dropping a late answer in JS does not stop its `Set-Cookie` -> test cookie sessions with a last-write-wins cookie jar, then a refresh and a reload (B396)
- 2026-12-22 [agents] (#659) a third fix for the same auth race brought a new fault -> when a fix round finds an older fault, give it its own row and design it whole
- 2026-12-22 [infra] a new GCS bucket lets every project viewer read its objects, so the plan identity of PRs could read backups -> for private data set the whole bucket policy (`google_storage_bucket_iam_policy`), not single members
- 2026-12-22 [db] `platform.re_erase` keeps unused invites, texts of members who left and append-only reasons -> to empty a copy of all personal data also walk `audit.columns` where personal
- 2026-12-22 [web] (#671) moving New job into the toolbar (#640) hid it behind the open side menu at 390 px, and no test or picture showed it -> look at a moved button at a narrow width too
- 2026-12-22 [web] (#671) without Docker the web app still runs in a real browser -> run Vite, and use Playwright routes for `/config.json` and `/v1/*` plus a made-up Supabase session in `sessionStorage` (`sb-localhost-auth-token`)
- 2026-12-22 [testing] (#666) red tests in `application/` imported the in-memory stores from `adapters/`; `pnpm boundaries` refused them only at the green commit -> run `pnpm boundaries` in the red step, and hand-write small fakes of the ports there
- 2026-12-22 [database] (#666) a new check in front of an old definer function closes nothing while `jovi_api` can still run the old one -> revoke it in the same migration, and say in the PR what the running version does meanwhile
- 2026-12-22 [database] (#673) `jobs.dispatch_view` locks the job row (`for update`), so it can't be used in a `stable` function or a list -> reads use the door `jobs.offer_job`
- 2026-12-22 [testing] (#673) `record-checks.test.ts` reads `mountRoute` calls as text, so a one-line arrow handler looks unmounted -> write the handler with a `{ }` body
- 2026-12-22 [database] (#674) a replay of a rule that reads other rows ("last business") wiped a login the live system kept -> run it in time order and read those rows as they were at the listed time; the live erase reads today's state (`infinity`), as `now()` is the start of the transaction
- 2026-12-22 [database] (#679) calling `ledger.balances` from the home read cost 500 ms at 100k jobs -> a read on every home load gets one grouped query, and an EXPLAIN at 100k jobs before the review
- 2026-12-22 [specs] (#665) a spec said "approved by Edan" where the source said "the coordinator's go ahead" -> copy the approval line from the source's `tasks.md`, never from the brief
- 2026-12-22 [web] (#694) the shell was only checked at desktop widths, and Edan found it squeezed on an iPhone; one 420 px drawer also ran off the screen because the page behind it was wider -> open a new page at 390 px and check `document.documentElement.scrollWidth` equals the window's width
- 2026-12-22 [ui] (#681) a border on a sticky header in a `border-collapse` table can scroll away with the rows, and a white header then has no line -> draw the line as an inset shadow on the header cells
- 2026-12-22 [ui] (#681) React sends clicks inside a portal (a row's menu) to the row's `onClick` too -> check `currentTarget.contains(target)` before a row click does anything
- 2026-12-22 [ui] (#681) a web `Button` with `disabled` has `pointer-events-none`, so a click on it lands on the clickable row behind it -> a clickable parent gives disabled controls their pointer events back, checked in a real browser
- 2026-12-22 [ui] (#681) a scroll box with a sticky header hides the focused row on Shift+Tab -> `scroll-pt-*` as high as the header
- 2026-12-22 [web] (#682) a Playwright route `**/auth/web-session**` also caught Vite's own `web-session.ts`, so the page stayed blank -> match API routes with the origin and path from the root
- 2026-12-22 [web] (#682) the installed Chromium is older than the repo's Playwright wants -> pass `executablePath: "/opt/pw-browsers/chromium_headless_shell"` in a cloud session
- 2026-12-22 [web] (#683) a 200 character value in a label and value row squeezed its label to a sliver -> `overflowWrap: "anywhere"` on the value, `flexShrink: 0` and a `maxWidth` on the label
- 2026-12-22 [ui] (#684) the v4 theme has no breakpoints (`sm:`, `md:` make no CSS) and the open side menu takes 264 px, so a card can be narrow in a wide window -> fold with `@container` and `@min-[…px]:`, and look at 900 px too
- 2026-12-22 [web] (#684) a page that opens something from the URL acted on TanStack's held data (`isPending` is false while an old answer is read again) -> wait for `fetchStatus === "idle"` and `isFetchedAfterMount` (`!isFetching` is not enough: it is also true while a read is paused, offline or with the tab hidden before a retry); test with a seeded cache, a held answer, offline then online, and a hidden tab
- 2026-12-22 [web] (#684) the calendar answers `''` for an erased person, the board `null` -> use `personName`, which takes both; fakes must copy the real empty name
- 2026-12-22 [web-tests] (#685) a timed-out DOM test runs on, and its open React `act` overlapping the next test's stops every later page from drawing -> let afterEach wait for the running step and start no new one after the test's `signal` aborts (`step()` in `job-type-tech-share.dom.test.tsx`)
- 2026-12-22 [web-tests] (#685) React's `act` returns a bare thenable without `.catch` -> wrap it in `Promise.resolve()` before chaining
- 2026-12-22 [web] (#686) the table's sticky labels (`z-10`) showed over the job drawer, which has no z-index -> `isolate` a box whose children use a z-index, and look at the page with the drawer open
- 2026-12-22 [ui] (#686) `truncate` in a table cell cuts nothing: the long text widens its column -> give the cell a `max-width` (`width` or `minWidth` of the column)
- 2026-12-22 [web] (#686) a page that moves to another route also breaks whole-app tests with their own fake API (`session-end.dom.test.tsx`) -> search `apps/web/src` for the old path in the red step
- 2026-12-22 [web] (#686) rendering the same React element again does nothing, so a test's "render again" helper never showed the new business -> `cloneElement` it
- 2026-12-22 [ui] (#686) `test:visual` reuses whatever answers on port 6007, so with several builders it tested another clone's Storybook -> run it on your own port
- 2026-12-22 [web] (#686) a mutation's callback saw the job of the render that sent it, so A's late answer acted on job B's list -> compare what was sent with a ref of what is open now
- 2026-12-22 [web] (#686) `searchJobsTable` lists the days ahead before earlier days -> to page back in time, keep `to`
- 2026-12-22 [web] (#687) supabase-js turns a 403 `session_not_found` into `AuthSessionMissingError` with status 400 -> count it as "already ended", or a log out retry fails forever
- 2026-12-22 [web] (#687) supabase-js `setSession` waits for its start up, so a hung refresh of the last person holds the next log in -> put a time limit on its refresh and log out calls
- 2026-12-22 [testing] (#687) a fake `window` with no `location` made supabase-js start up fail early, so a "waits for start up" test passed without the code -> give the fake a location, and take the fix out once to see the test fail
- 2026-12-22 [ui] (#688, #698) a test that loads the whole `@jovi/ui` door after `vi.resetModules()` passed alone and hit the 5 s limit under `pnpm verify` -> import the door at the top of the file, not in the test
- 2026-12-22 [lint] (#688) in a Biome grit rule, `$value <: contains JsObjectExpression()` also flags `style={[styles.x, { color }]}` (28 hits, not 6) -> match `style={$value}` with `$value <: JsObjectExpression()` for a direct object only
- 2026-12-22 [deps] (#688) `packages/ui` and `apps/mobile` install two copies of `expo` on disk (react-dom 19.3.0 and 19.3.1), though the bundle holds one -> count copies in the export's source map, not in `node_modules`
- 2026-12-22 [ui] (#698) Storybook loads both stylesheets, and a phone `px-4` that came later beat the web's `@min-[400px]:px-6` -> load the phone's sheet first, and run every web story when phone classes are added
- 2026-12-23 [mobile] (#698, #792) `expo export` without `--source-maps` keeps debug info, so the same commit looked 1 MB bigger -> measure with `--source-maps`; then the size is the same in any folder
- 2026-12-22 [ci] the `visual` job hung 20 minutes on "Install Chromium" (#686) -> look at the job's steps, cancel that run and re-run its failed jobs, don't wait
- 2026-12-22 [agents] a security review of the design before any code found 12 faults in the session order spec (#687) -> for auth, session and money items run `security-reviewer` on the spec, not only on the code
- 2026-12-22 [testing] A test that refuses a short number anywhere in a log line or error answer fails by chance, because the random `requestId` can hold it -> check `requestId` on its own and the rest without it
- 2026-12-22 [tests] a pool per person in a long db test file used up Postgres's 100 connections -> people in one file share `db.app()`
- 2026-12-22 [db] `jobs.estimate_job` answers null (404) to a member without `job.view_all` on someone else's job -> check `job.view_all` before calling it when the answer must be 403
- 2026-12-22 [db] a check like `(a is not null) = (b <> 'x')` passes when b is null -> write `(b is not null and b <> 'x')`
- 2026-12-22 [db] a signal trigger makes a write also wait on its business's `jobs.board_changes` row -> before adding one to a table, check that its writers take their other locks in the same order as job writes
- 2026-12-22 [infra] `pg_read_all_data` also gives `usage` on every schema, so what an extension grants to everyone may start to count -> check rights per schema that is ours, not on all
- 2026-12-22 [infra] the Terraform zip from releases.hashicorp.com downloads fine in a cloud session, and `terraform test` with `mock_provider` plans a module without cloud access -> use it instead of waiting for CI
- 2026-12-22 [docs] `prettier --write` on `infra/README.md` moves lines inside inline code -> format Markdown with `pnpm format` (Biome) only
- 2026-12-22 [db] the replay skipped every rejoin of a business, so a check on the same row could fail forever -> when a restore check gets a new rule, walk each early return of the replay and test that both agree
- 2026-12-22 [api] a repo that calls a new SQL function broke route tests of the same module: their fake db answers `[{}]` to SQL it does not know, which shows only as a 500 -> after a repo change run the whole module's tests and add the new function to each fake db
- 2026-12-22 [web] the browser's 8 px body margin made every `100vh` page scroll 16 px, unseen for weeks -> `styles/base.css` zeroes it; check `scrollHeight` against the window in a real browser, not only `scrollWidth` (B449)
- 2026-12-22 [design] Figma exports a node clipped by its parent and on the page's gray -> clone it to the page, export, delete the clone, then cut the corners clear (B449)
- 2026-12-22 [ui] an app class from `className` on a door component makes no CSS unless some `src/web` file holds the same word -> give the component a prop (`align`) (B449)
- 2026-12-22 [mobile] `aria-live` and `role="alert"` say nothing on an iPhone -> `useAnnounce(line)` in `packages/ui` reads an error out there; `Input` and `FormNote` already call it (B450)
- 2026-12-22 [api] one cap per address shared by all code purposes let a stranger's resets block a person's delete code -> count a limit that a stranger can fill per purpose, keep only the IP and day caps shared
- 2026-12-22 [testing] a red test at a module root or named after no source file (`dist.db.test.ts`) fails `check-structure`, and one in `application/` that uses integrations fails `boundaries` -> put it in `adapters/<kind>/` next to its source file
- 2026-12-22 [git] a merge commit also runs the typecheck hook on the working tree, so red tests block it -> stage the merge, build to green, then commit the merge first
- 2026-12-22 [api] `pdfkit` bundled by tsup stops at start: `unicode-properties` reads `data.trie` from disk next to the bundle -> copy that file (and the fonts) into `dist/`
- 2026-12-22 [api] outbox listeners run inside the request that wrote the event, queue handlers do not -> give a secret-key port only to a queue handler (ADR 0015)
- 2026-12-22 [deps] `pnpm install` or `pnpm add` here drops the `libc` lines and moves expo peers in `pnpm-lock.yaml`: the npm short metadata has no `libc` -> start from pre-develop's lockfile and run `pnpm install --lockfile-only --config.minimum-release-age=1` (full metadata), then check that the diff only adds lines; run it again if a peer flips
- 2026-12-22 [api] a rate limit taken in the route also counts repeats of an Idempotency-Key and refused calls, and a limit per id is bypassed when the action makes a new id -> take it last inside the write's transaction with `rateLimits.take(checks, query)`, keyed by the thing that stays (the job)
- 2026-12-22 [email] a retry under one email key must have the same body, or the provider answers 409 -> put every live value of the body (paid, logo id) in the queue item
- 2026-12-22 [testing] Six more tests refused a short number in an error answer that holds a random `requestId` -> send your own `x-request-id` and use `errorTextWithoutId` from `platform/testing`
- 2026-12-22 [db] One row that many writers bump in the middle of a transaction (`jobs.board_changes`) deadlocks them: turning a tech off while they set off on a job was a 500 since B256 -> bump a shared row from a deferred constraint trigger, so it is the last lock, and test both orders with `inOrderAtRow`
- 2026-12-22 [db] Updating a row the same transaction already wrote makes Postgres check its foreign keys again, even if the key did not change (a share lock on the parent row) -> write a shared row once per transaction, and test the race with a call that holds the parent row
- 2026-12-22 [testing] A db test file that opens a pool per person and closes none passes Postgres's 100 connections as it grows; the sign is slow 500s in the setup calls -> close the pools in `afterEach`
- 2026-12-22 [db] A deferred trigger with waiting events blocks `alter table` and `truncate` on its table in the same transaction ("pending trigger events") -> put `set constraints all immediate;` first in such a test or migration
- 2026-12-22 [db] In pgTAP, a subquery in the same `select is(...)` as a write reads the state from before the write -> read it back through a volatile plpgsql function or in the next statement
- 2026-12-22 [testing] a size limit test that made a real 1 MB PDF took 23 s here and over 120 s in CI -> test a limit at its exact edge with filler bytes, in more than one chunk so the adding up is tested too
- 2026-12-22 [design] A first drawing of a tech's employers added their pay into one total, which `database/rls.md` forbids (money is per business) -> read the standards for the data before drawing a screen, not only the design rules
- 2026-12-22 [ci] The spec gate wants a line that says `No-tests: <reason>` when a feat PR changes code and no test file; "No new test" fails it, and it reads the PR body as it was when the commit was pushed -> fix the body first, then push
- 2026-12-22 [web] A sticky box with several banners let the table's rows show through the gaps -> give the sticky box the page background, and look at it with two banners on a scrolled page
- 2026-12-22 [web] `useMutation`'s `isPending` and `variables` know only the last call -> for one waiting state per row give it a `mutationKey` and read `useMutationState` with `status: "pending"`
- 2026-12-22 [testing] With 5 builders on 4 CPUs `pnpm verify` fails on 5 s timeouts, in another test each time -> read the error, run that file alone, then `TURBO_CONCURRENCY=1 pnpm verify`
- 2026-12-22 [mobile] The app crashed at start on the first real iPhone: Hermes has no `Intl.PluralRules` or `Intl.Locale`, but Node does, so every test and the CI bundle passed -> the phone's tests now run with only Hermes's `Intl` and scan the source; a passing bundle does not show that the app starts
- 2026-12-22 [db] The deferred triggers of B420 broke the monthly backup copy ("pending trigger events"), and pre-develop did not show it: the restore test is not part of a PR's checks -> after a migration that adds a deferred trigger or changes a personal column, run `pnpm test:restore`
- 2026-12-22 [api] A new column that says who a person is (invited email) needs every function that matches or clears the old one (phone): disable, leave, erase, re-erase, delete account -> search `pg_proc.prosrc` for the table, not the migrations
- 2026-12-22 [testing] The API reads the web build's `index.html` once at start, so after `pnpm --filter @jovi/web build` the browser still got the old page and the pictures looked unchanged -> restart the API after a web build, and check the script name in the page
- 2026-12-22 [web] A hook inside a shared part such as `PageHeader` breaks pages tested with `expand` (it calls components as plain functions) -> read context with its `Consumer` and put effects in a small child
- 2026-12-22 [web] (#709) a sticky box with several banners let the table's rows show through the gaps -> give the sticky box the page background, and look at it with two banners on a scrolled page
- 2026-12-22 [web] (#709) `useMutation`'s `isPending` and `variables` know only the last call -> for one waiting state per row give it a `mutationKey` and read `useMutationState` with `status: "pending"`
- 2026-12-22 [testing] (#709) with 5 builders on 4 CPUs `pnpm verify` fails on 5 s timeouts, in another test each time -> read the error, run that file alone, then `TURBO_CONCURRENCY=1 pnpm verify`
- 2026-12-22 [web] (#711) a query that must stop for the rest of a visit (hidden card, 403) -> `enabled` as a function of `query.state` plus `gcTime: 0`: `invalidateQueries` skips it, and the next visit asks once
- 2026-12-22 [mobile] (#722) `expo export` exits 0 when `metro.config.js` lost Uniwind or points at a stylesheet that is not there -> a green export does not prove the styles; `scripts/phone-ui-metro.test.mjs` does
- 2026-12-22 [ci] (#722) a re-run job gets the event of its first run, so a line added to the PR body later is not in it -> read the body with `gh api` in the step
- 2026-12-22 [deps] (#726) `pnpm update hono@^5.0.3` took the newest 5.0.5, not 5.0.3 -> write the exact version in `package.json`, run `pnpm install --lockfile-only --no-frozen-lockfile --config.minimum-release-age=1`, put the `^` back and run it again; the lockfile diff was then only the hono lines
- 2026-12-22 [web] (#712) supabase-js keeps a session whose refresh was refused while its access token is still valid, and only then a 401 ends it -> in a test of "Supabase finds it dead", move the clock past the token's end
- 2026-12-22 [testing] (#712) supabase-js answers a second refresh from memory for a while after a failed one -> move the clock on before the next refresh in a test
- 2026-12-22 [testing] (#713) vitest gives modules a real `require`, so stubbing the global one changes nothing -> spy on `_load` of `node:module`
- 2026-12-22 [auth] (#713) the delete call itself may refresh the token, so a new token alone does not prove the account is alive -> compare its `iat` with the `exp` of the token of the send, plus a margin
- 2026-12-22 [auth] (#713) a phone's clock can be off by days, so its time and a token's `iat` can't be compared -> compare server times only
- 2026-12-22 [web] (#713) a dialog held open still goes with the page on the browser's back -> `useBlocker` for BACK, FORWARD and GO only, so the redirect to log in is never held
- 2026-12-22 [api] (#713) `no_login_email` means deleted on one route and alive on another -> read the application code before mapping an error code
- 2026-12-22 [ui] (#713) a bare icon in a flex row or column shrinks next to long content -> `shrink-0`, or a `View` around it on the phone
- 2026-12-22 [git] (#713) pre-commit typechecks the whole working tree -> set later red tests aside to commit a green slice
- 2026-12-22 [web-tests] (#734) the router's memory history asks `useBlocker` only for push and replace, never for back, so a leave check on Back can't pass or fail there -> use `browserLikeHistory` in `apps/web/test/estimate-page.fake.tsx` and try Back in a real browser
- 2026-12-22 [web-tests] (#734) `toMatch(/changed/i)` passed on a page that always says "can't be changed" -> match the banner's full words
- 2026-12-22 [web] (#734) a PATCH has no Idempotency-Key, so after a lost answer Try again looked like someone else's save -> compare the saved content with what was sent before saying it changed
- 2026-12-22 [money] (#734) `centsOfText` dropped every comma, so "12,50" became $1,250.00 -> take commas only between groups of three; `apps/mobile/src/features/new-job/form.ts` still has its own copy with this fault, use `centsOfText` there
- 2026-12-22 [web] (#735) a web test refuses `import.meta.env` in `src/`, so a fact of the build (its commit) can't be read that way -> put it in with Vite `define` and read it in `src/build-info.ts`; `loadEnv` in `vite.config.ts` needs no `process.env`
- 2026-12-22 [api-client] (#735) a failed call without a `status` may still have reached the API (the answer was lost), and so may a 2xx that does not match the contract -> never say "nothing was sent"; keep the Idempotency-Key for the next try
- 2026-12-22 [mobile] (#735) to look at a whole phone screen without a simulator -> a throwaway Storybook config outside git, with aliases for `expo-router`, safe area and the screen's hook
- 2026-12-22 [database] (#729) `now()` is the start of the transaction, so a write that waited for a row lock can save a time before the one it waited for, and a "not before" check then refuses it -> use `greatest(now(), <the saved time>)` when a time must not be before another row's or column's
- 2026-12-22 [ci] (#729) gitleaks reads a spec folder name after a word like "api" as a key, and it scans every commit, so rewording the line does not help -> `.gitleaks.toml` now allows the spec folder name pattern
- 2026-12-22 [api] (#729) a repeat of a write that needs more rights than reading must check those rights too (B407 again, on invoices) -> pass `readAgainWith` in `invoices.repo.ts`
- 2026-12-22 [analytics] (#730) cancel reasons are saved as the apps' English words, so `jobs.cancel_kind` matches on them -> change those words in i18n only together with that function, or the reason silently becomes `other`
- 2026-12-22 [web] (#731) `jobs-older.dom.test.tsx` failed 12 tests in a full verify on a machine shared by 4 agents (load 17), then passed alone -> run it alone before looking for a cause in the change
- 2026-12-22 [db] (#731) an `updatedAt` from an API answer never equals `updated_at` in Postgres (milliseconds against microseconds) -> compare with `date_trunc('milliseconds', updated_at)`, and with equal, not "at or before": `updated_at` is the transaction's start, so an edit that waited on a lock can save an older time
- 2026-12-22 [apps] (#732) the Close week step took its words from the live balances while its Idempotency-Key stayed fixed, so a background reload could change the amount under the finger -> fix the words, the request body and the key together when a confirm step opens
- 2026-12-22 [mobile] (#741) `readSavedJobWork` answers the saved copy as a success when there is no network, so reading again after a change can bring back older data -> when a page sets a newer answer itself, keep the held one over a `saved: true` read (`keepHeld` in `tech-job/moved-job.ts`)
- 2026-12-22 [mobile] (#741) A phone screen can be looked at without a device -> build a throwaway Storybook config in `packages/ui` whose Vite plugin stubs `expo-router`, auth and the data hooks, then take Playwright screenshots; don't commit it
- 2026-12-22 [analytics] (#748) a page that reads months before the asked one can reach year 0, which its own answer schema refuses (500) -> refuse such months in `monthSchema`, and give the answer's earlier months their own looser schema
- 2026-12-22 [db] (#748) Postgres guesses 1,000 rows for a set-returning function, so joining a materialized read of one to itself became a nested loop (1.4 s at 50,000 jobs) -> use a window function (`lead`) instead of a self join, and time it on a seeded big business
- 2026-12-22 [testing] (#748) a volatile fixture function in the `where` of an `update` runs once per row and makes a row each time -> make the row first, keep its id in a temp table, then update
- 2026-12-22 [security] (#752) `closeJob` answered the tech the closed job with address, notes and custom fields, while every other read had a time limit -> put a "may they see it" rule in the shared answer function (`jobs.job_answer`), not only in the reads
- 2026-12-22 [docs] (#752) `standards/security/permissions.md` still said techs see the customer 24 h after close, four days after #206 -> when an answer changes a rule, grep the standards for the old rule in the same PR
- 2026-12-22 [mobile] (#752) a plain `.ts` file that imports a value from a feature door with screens (`my-schedule`) breaks its vitest tests, as the door loads React Native -> put a pure helper two features need in `@jovi/shared`; import only types from such a door
- 2026-12-22 [mobile] (#754) `getExpoPushTokenAsync()` turns expo's auto server registration back on, so unregistering alone may not last -> to stop push, call `setAutoServerRegistrationEnabledAsync(false)` first, then `unregisterForNotificationsAsync()`, and never while a token read is running
- 2026-12-23 [autopilot] (#729) a review comment newer than the head commit's date can still be about the commit before it, when a push came late -> trust only a green `review` check run on the head sha
- 2026-12-23 [web] (#755) `import()` of a feature's door split almost nothing (438 -> 413 kB), as routes also import the door for its search check -> load a one-line page file and set `sideEffects` in `package.json`
- 2026-12-23 [web] (#755) `sideEffects: ["*.css"]` alone dropped `ui.css` from the build with no warning, as the door that imports it was skipped -> list that door too, and test the built CSS
- 2026-12-23 [web] (#755) React mounts a router error view twice, so a "reload once" mark written while rendering was spent with no reload -> decide in an effect
- 2026-12-23 [web] (#755) a router `defaultErrorComponent` also moves every other page error from the whole window into the shell -> expect the sidebar to stay when a page breaks
- 2026-12-23 [identity] (#756) the owner role holds `job.accept` and has no percent of its own by default, so the business default also decides jobs the owner does -> count the owner in when words say whose pay a default changes
- 2026-12-22 [identity] (#756) a tech who joins by invite always gets the invite's percent as their own share, so a new business default changes no one's pay until they are set to follow it -> name who keeps their share wherever the default is edited
- 2026-12-23 [web] (#756) a color variable of `@jovi/tokens` that no `@jovi/ui/web` class uses (`--color-text-quaternary`) is not in the built CSS, so the text silently takes its parent's color -> use only variables the UI package uses, and check colors in a real build
- 2026-12-23 [web] (#756) Chromium on a made-up `http://` host has no `crypto.randomUUID`, so the shell crashes -> route a made-up `https://` host in Playwright checks
- 2026-12-23 [ui] (#757) a Base UI Dialog that is taken away while open gives the focus back to its opener after the form that replaced it took it, so Escape did nothing there -> `Drawer` gives it back only when it was closed; `Menu` gives it back before the item's action
- 2026-12-23 [web] (#757) Base UI takes the first focus one animation frame after opening, so a fake-timer test that presses something at once can lose the focus now and then -> settle two frames (over 32 ms) after opening
- 2026-12-23 [web] (#757) `position: fixed` drawers of `features/ui` are under a portaled `@jovi/ui/web` layer (z 50), and that layer closes on their Escape -> `OverPanel` round them until B470
- 2026-12-23 [ui] (#757) a sandbox's Chromium of another version fails about 6 stories on text only -> `PLAYWRIGHT_BROWSERS_PATH=/tmp/pw pnpm exec playwright install chromium-headless-shell`, then make the pictures with it
- 2026-12-22 [ui] (#758) a link's `aria-label` hides the numbers inside it from screen readers -> point `aria-describedby` at them (`ChartLink`)
- 2026-12-22 [ui] (#758) a new example in a story can pass `test:visual` against the old picture, as it is under 1% of the pixels -> delete that baseline and make it again
- 2026-12-22 [web] (#758) in a browser check with made-up answers, one missing field shows only as an endless "Loading" -> check the fake against the contract's response schema first
- 2026-12-23 [ui] (#758) every `test:visual` test fails here when Playwright's own Chromium is missing -> set `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium`
- 2026-12-23 [web] (#758) tests of other pages open `/insights` with their own fake API, so a changed page breaks them -> search tests for the route, not only the feature's file names
- 2026-12-23 [ui] (#758) a `relative` cell in a row covered by its link's `after:inset-0` takes the clicks -> keep cells unpositioned, and press them in `visual/keys.spec.ts`
- 2026-12-23 [web] (#766) In `session-owner.ts` a value read before waiting for the log in on its way can be a held token of a session that has ended -> wait first, then read; test a call that starts between the end and the settled log in
- 2026-12-23 [web] (#766) A value read across an `await` can be older than what an event set meanwhile -> note the current value before the read and only write if it is unchanged; test by starting the read at each microtask around the save
- 2026-12-23 [specs] (#767) a design's status table can promise a button the API refuses (Close the job from Accepted: `jobs.close_check` wants `arrived`) -> check each status against the SQL before approving the table
- 2026-12-23 [money] (#767) `businessShareCents` includes the business's own parts, `businessKeepsCents` does not -> never label the first "You keep" when the business paid for parts
- 2026-12-23 [testing] (#767) a photo test that waited a fixed 20 turns of the loop failed on a busy machine, as `crypto.subtle` answers from another thread -> wait until the screen says it is done, with a limit
- 2026-12-23 [web] (#767) a part typed but not added would be lost by the main button -> when a form has a small form inside, stop the main button until the small one is added or cleared
- 2026-12-23 [web] (#767) a panel that finds its job in the list goes away, with what was typed, once a filter drops the row -> hold the open row (`use-open-job.ts`) and test forms with a view that drops the result
- 2026-12-23 [web] (#767) "may have been saved" kept in a form's state is lost when the form closes -> keep it by business and id until an answer is sure
- 2026-12-23 [ui] (#767) Playwright asks for a newer browser than the container has -> `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell` for `test:visual`
- 2026-12-23 [storage] (#767) hosted Supabase Storage sends "already exists" as HTTP 400 with `statusCode` 409 in the body (supabase/storage #1689) -> read the body, not only the HTTP status (B500)
- 2026-12-23 [web] (#769) a form that sends only what changed skips the write when a lost answer is followed by going back to the old value, though the API may hold the new one -> keep what was sent without a sure answer as unsure and send it again; only a 4xx says nothing was saved (the client also fails with status 200 when it can't read the body)
- 2026-12-23 [web] (#769) focusing a field inside a Base UI dialog in an effect runs before Base UI notes what had the focus, so closing went back to the row of an earlier opening, and only from the second opening on -> use the `Drawer`'s `startAt` and `returnTo`, and test the second opening
- 2026-12-23 [web] (#769) a closed Base UI panel leaves the page two frames later, so a dom test that settles for 25 ms passes or fails by luck -> settle for 50 ms
- 2026-12-23 [ui] (#769) a Base UI dialog opened inside another draws no scrim unless `forceRender` is set -> the shared `Dialog` sets it
- 2026-12-23 [web] (#768) A picture can show free techs before the job exists, but `getFreeTechs` needs a job id and `getBoard` only knows now -> check which route sends each value in a picture before the spec
- 2026-12-23 [web] (#768) A `useQuery` with `enabled: false` still returns what is in the cache, so a line showed without its permission -> gate the value by the permission too, not only the read
- 2026-12-23 [ui] (#768) Every open Base UI dialog hears Escape on the document, also one behind another -> `Drawer` ignores an Escape from inside another `aria-modal`; new layers need the same check
- 2026-12-23 [ui] (#768) Base UI's `Radio.Root` puts a hidden input after itself, so `last:` and `not-last:` never match the last row -> style by index
- 2026-12-23 [web] (#768) A form opened from the shell counts in every page's first load -> load it with `import()` after the page is up, and `beforeAll(loadNewJob)` in tests with fake timers
- 2026-12-23 [web] (#768) `getFreeTechs` also lists techs who take no offers, and one such id in `sendOffers` refuses the whole send -> with no board send no `techIds`; a fake must refuse like the API does
- 2026-12-23 [web] (#768) `sendOffers` has no "only free techs" mode, so the web filters the techs and sends again after a refusal -> move that choice to the API (sends to free techs only, skips who takes no offers), then remove the web's filter and second send
- 2026-12-23 [web] (B394) A test that logs in with "Stay logged in" offered raced the page's first look at the cookie: a log in before its answer keeps the left-over flag up, and Log out then waits for Supabase -> `await authClient.getSession()` before the log in; run a page test alone too, since tests before it hide the race
- 2026-12-23 [api] (#761) a shared helper that called `assertCan` for two routes failed `record-checks.test.ts` -> call `assertCan` in each `mountRoute` handler itself
- 2026-12-23 [db] (#762) An RLS policy on `jobs.jobs` still gave a tech the whole row, with an id every API answer hides -> when an answer hides a column, check the table's own `select` policies too
- 2026-12-23 [db] (#762) `now()` is when the transaction began, so a call that waited for a lock can pass a time limit that is over -> after the lock, also check that the other side has not happened
- 2026-12-23 [db] (#762) An undo read who else used the customer before it locked the row, so a save at the same moment lost its customer -> lock the shared row in its own statement first, then read
- 2026-12-23 [db] (#762) An undo compared the saved value with the one it wrote, so it could not see that someone saved the same value again -> a later write takes the field out of the undo's list, even when the value is equal
- 2026-12-23 [db] (#763) `customers.email` has a lower case check, so a customer fixture can't have an address with capitals -> put it in `documents.invoices.sent_to` with a direct write
- 2026-12-23 [db] (#763) `pnpm test:db` runs only the API's `*.db.test.ts`, not pgTAP -> for `supabase/tests` run `scripts/db-test.sh` with `PGHOST` and `PGPORT`
- 2026-12-23 [api] (#764) a path that hides who has an account also leaks through its failures: a 503 or a slow vendor only a known name can hit -> give every outcome the same answer after one fixed time, and tell the failure only in the log and alert
- 2026-12-23 [mobile] (#772) a phone's permission dialog can outlive the session, so its yes ran a sign-up with nobody signed in and turned push back on -> check the session inside the action itself, not only in the screen that calls it
- 2026-12-23 [mobile] (#773) a retry that reads who is signed in only after the first answer can send as the next person, who signed in while that call was on its way -> read the person before the first send and compare just before the second
- 2026-12-23 [autopilot] (#773) a full `pnpm verify` on the shared machine ran past the 10 minute limit of a foreground command and was cut off in the web tests -> run it in the background and wait for its exit code
- 2026-12-23 [ui] (#775) react-native-web drops `pointerEvents: "box-none"` in an inline `style`, so the bar took the page's touches in Storybook -> use the `pointerEvents` prop, or `StyleSheet.create`
- 2026-12-23 [ui] (#775) an inline `start: 6` ignores `dir="rtl"` in Storybook, a class (`start-1.5`) follows it -> place things with classes, keep `style` for measured numbers
- 2026-12-23 [mobile] (#775) the phone bundle is 9.6% over its size before B349, and the CI check compares only with the PR's base -> decide on the budget before the next v4 screens
- 2026-12-23 [mobile] (#775) a list's loading, empty and error states sat outside the list, so they missed the tab bar's room -> give every state of a tab the room, not only the ready one
- 2026-12-23 [web] (#777) A write with no Idempotency-Key whose answer got lost can land after Try again's own read, so the retry is refused as changed by someone else -> on that refusal read once more and check if the saved text is the person's own before showing a conflict
- 2026-12-23 [database] (#777) `send_estimate` was replaced in a later migration than the one that made it -> before a drop and create, grep all migrations for the function and start from its newest body
- 2026-12-23 [ci] (#779) `pnpm test` failed on an idle 4-core machine: turbo starts all 6 packages at once and each vitest takes all the cores -> measure `turbo run test --force` with fewer tasks before blaming a test
- 2026-12-23 [testing] (#779) Vite 8 refuses a second `vite build` in the same project ("Found another Vite build process"), so two tests that build can fail together -> own `--outDir` and `--bypass-lock`
- 2026-12-23 [testing] (#779) `performance.now()` stands still under fake timers: a busy wait on it never ends -> use `process.hrtime`
- 2026-12-23 [testing] (#779) Turbo's strict env mode dropped `VITEST_MAX_WORKERS` -> it is in `globalPassThroughEnv` now, `TURBO_ENV_MODE=loose` is no longer needed for it
- 2026-12-23 [testing] (#779) A page test that repeats a whole flow in a loop is the first to pass 5 s under load -> give it the fewest rows its checks need
- 2026-12-23 [db] (#776) A notice's foreign key locks the job (`for key share`), which waits for a resend's `for update` -> a function that writes a row and then a notice of its job locks the job first (`jobs.lock_for_notice`), else the two can deadlock
- 2026-12-23 [testing] (#776) The fake PDF writer gave other bytes on each call, so a "same key and body" retry test could not pass -> a fake keeps the promises of its port: same document, same bytes
- 2026-12-23 [testing] (#776) `db.admin` has 2 connections: a gate test that holds one in `begin` and starts the waiting call on the other hangs in `untilWaiting` -> run the waiting call through the API pool
- 2026-12-23 [db] (#776) A new `documents` function for `jovi_api` is pinned in two pgTAP lists, `business_isolation.sql` and `invoices.sql` -> add it to both in the red step
- 2026-12-23 [security] (#776) A hidden field still told the secret twice: the rule that hid it compared with the saved email, and its write moved `updated_at` in the same answer -> for a "never tells" rule (B435), test that the whole answer is equal for the two cases, with `updated_at` backdated (now() stands still in pgTAP)
- 2026-12-23 [autopilot] (#762) with one subagent call per phase, the slowest item holds back all the others in the same message -> put short work (specs, reviews) in its own message and long builds together
- 2026-12-23 [web] (#785) a test named after a topic (`legal-footer.test.ts`) fails `pnpm structure` in a folder with no `index.ts` -> name a new test after the code file it tests, or put it in the feature's root
- 2026-12-23 [web] (#785) the auth page tests refuse any visible word not in `en.ts`, also "·" and "." -> give separators in JSX a key too
- 2026-12-23 [legal] (#785) a policy written from the specs had three untrue lines (kept usernames, History, the address on every email) -> have a reviewer check every claim against migrations and code before a legal text merges
- 2026-12-23 [db] (#787) a row in `analytics.get_started` used to mean "hidden", so `on conflict do nothing` was right until a second fact joined the row -> when a table gains a second reason to have a row, recheck every `on conflict do nothing` on it
- 2026-12-23 [web] (#787) one icon map behind `Icon` puts every new icon in the first load (23 icons: 3 kB) -> icons only some pages draw get their own component and name map, like `JobTypeIcon`
- 2026-12-23 [api] (#786) a spec said "read `identity.users` as the caller, no migration", but `jovi_api` has no table grants (ADR 0014), the same miss as #498; only the db test showed it (403) -> a spec with a new API read names its definer function, migration and `business_isolation.sql` line from the start
- 2026-12-23 [web] (#784) TanStack's `useMutation` callbacks follow the latest render, so an answer for business A can land in B's callbacks -> put the business id in the mutation's variables and compare it
- 2026-12-23 [web] (#784) a form that reads its business from props kept A's typed values when the business became B -> key the form by its business id
- 2026-12-23 [web] (#784) reading again on Back misses an answer that lands after the panel closed -> invalidate in the mutation's own success, for every list the answer changes
- 2026-12-23 [web] (#784) an infinite query's `dataUpdatedAt` also moves when only a next page is read -> date a row by when its object changed, not by the list
- 2026-12-23 [web] (#784) a test that opens whole pages in a loop over statuses passes alone and times out under load -> use `it.each`, one page flow per test
- 2026-12-23 [web] (#798) `@jovi/tokens` had no `sideEffects` in `package.json`, so its contrast pairs were in the first load -> list it in every workspace package the web uses
- 2026-12-23 [web] (#798) a query with `gcTime: 0` can still show its old answer when its page opens again at once -> start typed rows only from data with `isFetchedAfterMount`
- 2026-12-23 [web] (#803) `useNow` moves once a minute, so something made since then can look one day longer ("8 days left") -> take that minute off before rounding days up
- 2026-12-23 [web] (#803) a test fake that calls `preventDefault` on every click un-picks native radios in happy-dom -> cancel only clicks on links
- 2026-12-23 [autopilot] (#786, #793, #801) two PRs green on their own merged minutes apart with one migration version, and pre-develop broke for every push -> list the migrations on `pre-develop` right before each merge that adds one
- 2026-12-23 [web] (#803) a call that replaces a record (a new id and link) is not safe to retry with the old id after a lost answer: it says 404 -> drop the old id and read the list again
- 2026-12-22 [infra] (#742) Supabase documents no read-only Storage key: `sb_secret_` keys always act as `service_role` and S3 access keys skip RLS -> narrow access needs an RLS rule of our own
- 2026-12-23 [infra] (#742) The exit plan check read the text `'storage.object.get_authenticated'` as a table and had no way to list a setting -> list settings as `setting <name>` in `supabase-only.json`
- 2026-12-23 [infra] (#742) `image.mjs --write` before Biome formatted the scripts left a stale tag -> format first, write the tag last
- 2026-12-23 [db] (#742) A policy that passes a column to a definer function runs it for every row, also for strangers with the public key -> keep the column test in the policy and wrap the function as `(select fn())`
- 2026-12-23 [mobile] (#792) `zod` brings all its language files (275 KB minified) because Metro does not tree-shake `export * as locales` -> answer that import with English in `metro.config.js`
- 2026-12-23 [db] (#793) a new argument with a default makes a second function beside the old one, and the old call turns ambiguous -> drop and make it again in one migration, set the grants again, and check the old call (also a prepared one) still resolves
- 2026-12-23 [queue] (#794) payload schemas are strict, so a new key in an item queued by SQL is refused by the API version still running, and parked after 5 tries -> add the key only when the API says it reads it (a transaction setting), or let the API accept it one release earlier
- 2026-12-23 [pdf] (#794) pdfkit unpacks a PNG with no limit: a 292 KB file took the process to 688 MB -> check the header size and unpack with a hard limit before giving an uploaded picture to pdfkit
- 2026-12-23 [git] (#796) `git merge -m` with the scope `repo` was refused by commitlint and left the merge uncommitted -> use a scope from `scope-enum`, such as `chore(agents): merge pre-develop ...`, then check `git status`
- 2026-12-23 [mobile] (#797) an export shared after the API answered went to whoever was signed in by then -> bind a device or store to the person at the press, before the call
- 2026-12-23 [api] (#799) a bound JSON string sent as `$3::jsonb` reached Postgres as one JSON string and every edit answered 500, while the fake db tests passed -> write `$n::text::jsonb`, and run the `*.db.test.ts` of a new door before calling it done (2026-12-27: two older doors still had it, so no saved filter and no push ticket was ever kept; `platform/db.test.ts` now fails on `$n::jsonb`)
- 2026-12-23 [db] (#799) an undo of a tech's add compares values, so it took back what the owner had saved with the same value, and removed a customer whose phone alone was edited -> a new owner write to a customer calls `jobs.keep_saved_customer`
- 2026-12-23 [api] (#799) a NUL in a text field passes zod and Postgres answers 500; `createJob`, `addOwnJob` and job edit still take one in name and address -> a new text field uses `anyControl` or `controlExceptLines` from `packages/shared/src/control-characters.ts`; the old ones need a backlog item
- 2026-12-23 [web] (#799) `customer-panel.dom.test.tsx` ("the business changes from A to B") expects B's draft not to contain "201", but the draft holds a random id that sometimes does, so verify failed once -> check the draft's fields without its id, needs a web fix
- 2026-12-23 [specs] (#800) a yes was copied into a later spec in narrower words (issue 770 "no customer message goes out", B321 "for the skipped steps") -> quote the approved words of a decision, do not reword them
- 2026-12-23 [api] (#804) A calendar-day limit fits `RateLimits.take`, whose window starts at the first hit -> put the UTC day in the key and work out the wait to midnight yourself
- 2026-12-23 [api] (#804) A refused `RateLimits.take` can leave a counter row whose window has ended, with hits = 1 -> read counters with `ends_at > now()`
- 2026-12-23 [ui] (#805) `playwright test` looks for its own Chromium version and fails in the cloud -> set `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium`, then check that existing phone baselines still match before trusting a new one
- 2026-12-23 [database] (#807) a new signature of a definer function failed `business_isolation.sql` only in the full pgTAP run -> add it to that file's grant list in the red step
- 2026-12-23 [testing] (#807) a red pgTAP test expected "everyone else" without the owner when a dispatcher sends -> an owner's role holds `job.accept`, so count them unless they are the caller
- 2026-12-23 [api] (#808) The apps parse answers with the API's own strict enum, so one new value breaks every older app -> a new value in an answer's enum needs a tolerant `response.reads` on the route
- 2026-12-23 [web] (#808) A test that mounts the whole shell and pins the full list of API calls breaks on the shell's own reads -> assert the calls the rule is about, and break the code once to see it fail
- 2026-12-23 [api] (#810) new arguments on `jobs.search_jobs` broke tests that pin the argument count in two modules (jobs and the analytics export) and two pgTAP grant checks -> grep `toHaveLength(` and `to_regprocedure('jobs.search_jobs` before adding a filter
- 2026-12-23 [autopilot] (#786, #793) two lanes merged the same migration version within minutes, and CI on each PR was green -> before a merge, list the versions on `origin/pre-develop` again and rename on a clash
- 2026-12-23 [testing] (#813) the visual tests passed though two stories had changed: a small change on a mostly empty page is under the 1% limit -> after changing a story, update its baseline by name with `--update-snapshots=all` and look at the picture
- 2026-12-23 [testing] (#813) one `wait(120_000)` inside a single `act` moves `useNow` only one minute, because its next timer starts after the render -> wait a minute at a time when a test needs the later minute
- 2026-12-23 [web] (#814) a B460 test pinned that What got away has no button, so the item that adds it had to replace that test -> when a spec adds what an older test refuses, name that test in `shape.md`
- 2026-12-23 [web] (#815) a build step that reads code with a regex also counts comments as uses (`app.name` looked used, only a comment named it) -> read string literals from the syntax tree (`parseSync` and `Visitor` from `vite`)
- 2026-12-23 [web] (#815) a Vite module made by a plugin whose id ends like a key (`jobs.close.less`) is read as a stylesheet -> end the id in `.js`
- 2026-12-23 [web] (#815) to look at every web page on real data, copy `scripts/e2e/run.mjs` (other ports and `LOAD_DB_NAME`), replace its steps, set `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium_headless_shell`, and delete the copy
- 2026-12-23 [infra] (#815) `docker build` works in a cloud session: start `dockerd`, use `--network host`, and add the proxy's CA to a copy of the Dockerfile with `NODE_EXTRA_CA_CERTS`
- 2026-12-23 [testing] (#815) `pnpm verify` beside other agents (load over 16) times out a random 5 s test -> run that file alone, then verify again; passed packages come from the cache
- 2026-12-23 [api] (#816) a POST page that saves and then reads again could answer "nothing changed" when only the read failed -> build the answer from the saved decision, read again only after a refusal
- 2026-12-23 [db] (#816) `jobs.contact_seen` tells what a tech typed, not where an email goes: with the saved address cleared it passed the check and the count found no inbox (500) -> a send also checks `customers.email_of`
- 2026-12-23 [web] (#816) a contract added to a `packages/shared/src/contract` file the web already uses counts in its first load, used or not -> HTML page contracts live in their own file (`messaging-pages.ts`)
- 2026-12-23 [db] (#816) a new notice kind or refusal reaches the API version still running (500) -> the database writes it only when the API says it knows it (a transaction setting, as #794)
- 2026-12-23 [api] (#816) a connection lost at the commit is a raw driver error (`CONNECTION_CLOSED`), not `unavailable`, so a page answered JSON 500 -> `isConnectionLost` in `platform/db.ts`, and never say "nothing changed" after a write
- 2026-12-23 [api] (#816) a route that catches an error to answer its own page skips the error handler, so nothing reached the error tracker -> log, `capture` and set `errorReported` there
- 2026-12-23 [web] (#823) a new footer button for a status broke two `job-panel.dom.test.tsx` tests about other things, as the fake `job()` is accepted and they list every button -> run all of `features/jobs`, `team` and `customers` after a footer change
- 2026-12-23 [web] (#824) A drawer that takes the place of an open panel lost its focus to the row that opened the panel -> close the panel without giving the focus back, and test where the focus is
- 2026-12-23 [web] (#824) The calendar had its own query key, so job actions elsewhere had to name it -> put a page's job reads under `["jobs", …]`, every job action reads them again
- 2026-12-23 [ui] (#824) Blocks placed by time covered each other when their words were taller than their minutes -> work out lanes from the drawn height, not the job's length
- 2026-12-23 [web] (#824) A side panel drawn only while the page's data is there closed when an arrow asked for another day -> hold what the panel needs with the open item, and test it with a read that never answers
- 2026-12-23 [web] (#825) a job number written as "#" and 3 or 4 digits in a file under `apps/web/src` fails the raw hex color test -> build it from the number, as `numbered` in `test/people-panel.fake.tsx`
- 2026-12-23 [api] (#839) a picture in an Expo push (`richContent.image`) shows on Android only; iPhone needs a notification service extension in the app -> plan an app build for it
- 2026-12-23 [testing] (#839) a deleted app picture broke a file test in `scripts/` that no app test run shows -> search `scripts/` too before you delete an asset
- 2026-12-23 [web] (#817) the built API kept serving the old web build after `vite build` in the e2e stack, so new CSS looked broken -> restart the API after each web build
- 2026-12-23 [web] (#817) a page that starts to read its address (`useSearch`) breaks tests that draw it with no router -> grep for tests that render the page itself, not only the fakes
- 2026-12-23 [web] (#817) a test that looks for a word anywhere on the page (`not.toContain("Edit")`) hit the page's own subtitle -> look for the link or button by role
- 2026-12-23 [web] (#817) a merge with no conflicts still broke the types: `NewJobDrawer` got a required prop while a new caller was on this branch -> run `pnpm typecheck` after each merge of pre-develop
- 2026-12-23 [tests] (#831) a new required field in a contract answer makes every route of it answer 500 in the red step, which hides the real reason -> let the repo answer a fixed value first, then see the tests fail on behavior (B494)
- 2026-12-23 [web] (#830) a button turned off while it sends loses the focus, so a check that opens then can't give it back -> `Dialog` falls back to the panel under it; try Escape and then Tab in a real browser
- 2026-12-23 [web] (#830) a check moved out of its form into `OverPanel` also shows after the form closed -> draw it only while the form is open
- 2026-12-23 [web] (#830) `text()` sets no line height and the shared Drawer's body is 20 px, so a big number sat on the line above it -> use `DrawerAmount`
- 2026-12-23 [web-tests] (#830) a focus check passed alone and failed in the full run, as the panel takes the focus a frame later -> wait for the focus with `vi.waitFor`
- 2026-12-23 [web] (#830) a panel beside the page lets the owner open job B while A's send waits, and a detached mutation keeps the callbacks of its last render -> compare the sent job with a ref of the open one, wait per job (`useMutationState`), say a late failure on the page (`useLateAssigns`)
- 2026-12-23 [web] (#830) a form that can be closed while it sends got the old answer in the next form -> count the form's visits and drop an answer of an older one
- 2026-12-23 [mobile] (#818) auth-js alone saves the session under `supabase.auth.token`, supabase-js under `sb-<first part of the host>-auth-token` -> always give `storageKey` when using auth-js directly, or the update logs everyone out
- 2026-12-23 [api] (#819) Postgres refuses half a surrogate pair (`"\ud800"`) in JSON just as it refuses a NUL, so both are a 500 -> a text that ends in a `jsonb` value checks `halfCharacter` too, not only control characters
- 2026-12-23 [contract] (#819) zod's `.overwrite()` changes a text and keeps it a string, so `openapi.yaml` stays the same and `.min()` still works after it -> use it, not `.transform()`, to tidy an input
- 2026-12-23 [testing] (#820) three old tests clashed with the B381 spec but were not in its "Old lines" list (an exact SQL row, two tests that read a screen's file by name) -> before approving a spec, search all tests for the function and the file names it changes
- 2026-12-23 [mobile] (#820) a feature's real screen can be drawn without a phone: a throwaway Storybook config that replaces the auth, shell and router doors with stand-ins showed squeezed words at 320 that no test saw -> do this before calling a screen done
- 2026-12-23 [ui] (#820) `phone-sheetpage--full` fails locally on text smoothing alone (2% of pixels, same layout) -> compare the pictures before touching a baseline
- 2026-12-23 [mobile] (#820) a hook that keeps a money call's state per mounted screen let two screens send it twice -> keep it above the screens, keyed by person and business, and drop it with `onPersonLeaves`
- 2026-12-23 [mobile] (#820) doubling every text's size in a browser render showed amounts broken in the middle and a dialog off the screen -> do this for each v4 screen; `adjustsFontSizeToFit` does nothing on the web
- 2026-12-23 [mobile] (#821) TanStack Query keeps the old `data` through an error, so a 403 followed by an offline read showed names again -> resolve a refusal as `{ refused: code }`, and test ok, 403, offline in a row
- 2026-12-23 [mobile] (#821) the first full build was 37.6 KB, over the 30 KB cap, and it was measured only at the end -> export and measure after the first working screen
- 2026-12-23 [mobile] (#821) async functions, key maps, one-use class names and extra exports weigh more in Hermes than they look -> plain promises, template keys for `t()`, classes that are already used, and few exports
- 2026-12-23 [ui] (#821) react-native-web always gives `fontScale` 1, so stories never show large text -> set the scale in a small harness and look at 320 wide and about 2x
- 2026-12-23 [ui] (#822) a story gained a whole field and its old picture still passed: pale lines and small text stay under the 1% pixel limit -> after changing a story, update its picture with `--update-snapshots=all` for that story and look at it
- 2026-12-23 [mobile] (#822) tests in `features/shell` read other features' files by path, so moving code out of a screen fails them only in the full run -> search `features/shell/*.test.ts` for the file name before moving code
- 2026-12-23 [mobile] (#822) `expo export` without `--source-maps` makes a bundle over 1 MB bigger -> compare sizes only between exports made with the same flags
- 2026-12-23 [infra] (#828) PowerShell drops the inner quotes of JSON passed to `gcloud` -> give a `cmd /c '...'` form next to the bash one
- 2026-12-23 [infra] (#828) CI identities have no alerting right -> an alert goes in `bootstrap`, applied by a person, and does nothing until then
- 2026-12-23 [ui] (#826) Back and the title overlapped at doubled text, because equal `flex-1` sides ignore how wide their words are -> check `useRoomy()` and let the sides keep their own width when it is false
- 2026-12-23 [ui] (#826) `--update-snapshots` left the old icon picture in place, as one new icon changes under 1% of it -> use `--update-snapshots=all` for a story you changed on purpose
- 2026-12-23 [mobile] (#827) a query that is off (`enabled: false`) is still `isPending`, so Jobs said "Loading" forever when the read it waits for failed -> count it as pending only when it is on
- 2026-12-23 [mobile] (#827) a screen that returns another tree per state rebuilds its search box and the keyboard closes -> one list, with the state card as `ListEmptyComponent`
- 2026-12-23 [mobile] (#827) TanStack Query keeps old data under an error, so a refused list came back with the next offline read -> return the refusal as the query's answer (`readJobsPage`)
- 2026-12-23 [mobile] (#827) a refused page 2 of an infinite query leaves page 1 in memory -> drop the other pages in `structuralSharing`, which runs before an answer is kept (`jobsPaging`)
- 2026-12-23 [web-tests] (#841) a new fixture reused the id of the fake's owner, so a filtered table kept the owner's row and it looked like a search bug -> check a new fixture id against `test/people-api.fake.ts`, and look for React's "two children with the same key" warning first
- 2026-12-23 [web] (#841) a confirm that removes the button that opened it loses the focus, as the list is read again after the dialog closes -> give `Dialog` `returnTo={openDrawer}` (or `pageHeading` when no panel is open)
- 2026-12-23 [web] (#841) a hook kept its open confirm when `businessId` changed, so A's person could be sent with B's id -> reset open state during render as `use-member.ts` does, and put `businessId` in the mutation's target
- 2026-12-23 [web] (#842) `download` on a link to another origin does nothing, and Storage signs PDFs with no file name, so a PDF link would take the app's place in the tab -> open it with `downloadLink(..., { newTab: true })`; a true download needs a name in the API's signed link
- 2026-12-23 [web] (#842) Tailwind classes in `apps/web` that `packages/ui` doesn't use had no effect on the page (`sm:px-10` on a `Card`) -> use a style with tokens there, and look at the page in a browser
- 2026-12-23 [web] (#842) test fakes answered 403 with `forbidden`, a code the API never sends, so tests passed while a refused read left data on screen -> use `isGoneCode` from `@jovi/shared`, and fake a 403 as `permission_denied` or `no_business`
- 2026-12-23 [ui] (#843) a Base UI panel gives the focus back to the first tab stop inside what had it, not to a `tabIndex={-1}` box itself -> expect the box only when nothing in it is a stop
- 2026-12-23 [web] (#843) New job's customer lookup saves the draft by itself -> an opening that fills fields in must hold that save back until the person changes something
- 2026-12-23 [web] (#843) the built web can be looked at with no server: Playwright `page.route` on `https://jovi.test` serves `dist` and fakes `/v1`, with a made-up session in `sessionStorage`
- 2026-12-23 [testing] (#845) `apps/api`'s plain `vitest run` leaves out `*.db.test.ts` without a word -> run `pnpm --filter @jovi/api test:db` with `TEST_DATABASE_URL` after a migration
- 2026-12-23 [database] (#845) `test-db.db.test.ts` misses a `drop function` whose name is on the next line and calls the old signature stale -> keep `drop function <name>(...)` on one line
- 2026-12-23 [testing] (#845) `apps/mobile` `invite-flow.test.ts` fails now and then: its `PERSONAL` pattern has `555`, and `kept()` prints the query's `dataUpdatedAt`, whose digits can hold it -> leave clock fields out of what is printed, or match a whole phone
- 2026-12-23 [test] (#851) `vi.useFakeTimers()` then `setSystemTime` to an earlier time makes an animation frame take 17 to 31 ms, by the real clock's milliseconds; `settle()` waits 30 ms, so Base UI's focus came late 1 time in 16 -> `vi.useFakeTimers({ now })`. Other web fakes still use the old pair
- 2026-12-23 [db] (#851) #850 had taken the same migration time (20261224040000) as this PR's spec -> look at the files of open PRs again right before the push
- 2026-12-23 [web] (#859) the web's style tests read plain text: `#1042` in a comment counts as a raw hex color and a variable named `left` before a colon as a left/right style -> write "job number" and name it `kept`; run `src/styles` and `built-for-change.test.tsx` before `pnpm verify`
- 2026-12-23 [web] (#859) a real browser check needs no API or log in: serve `vite build`, fake `/config.json` and `/v1/*` with Playwright's `page.route`, and put a made up token under `sb-<supabase host>-auth-token` in `sessionStorage`
- 2026-12-23 [mobile] (#861) tests for "nothing is asked" could not fail while that choice lived in a React hook, which vitest can't load here -> put when to ask in a plain function (`timeToAsk`) and test that
- 2026-12-23 [web] (#864) TanStack's `Link` sets `aria-current="page"` itself, also on a parent path, so Business was marked on every Settings tab; tests with the plain link did not see it -> `RouterLink` is `exact`; test a link's current mark with the real router
- 2026-12-23 [infra] (#846) a log filter that looks for `/logo/` anywhere in a URL also hid `/v1/businesses/{id}/logo/{id}/finish` -> anchor URL patterns at the host and try them on every route in `openapi.yaml`
- 2026-12-23 [infra] (#846) Terraform is not installed in the container -> the zip from releases.hashicorp.com works for `fmt` and `validate` (check its SHA256SUMS)
- 2026-12-23 [infra] (#846) a log exclusion on `referer` or the raw path let a caller hide any call (`Referer: https://x/e/`, `/e/../auth/password-logins`, which our server runs) -> treat both as the caller's text and test what must stay logged
- 2026-12-23 [mobile] (#847) The phone checks the whole saved close list with the `closeJob` contract, so a stricter input rule makes one old entry lose them all -> when an input rule gets stricter, clean saved entries on read and test one that cleans to nothing
- 2026-12-23 [db] (#847) A definer function that locks first and checks the owner after lets a caller hold or wait on rows that are not theirs -> put the own-row rule in the `where` of the `for update` read (now in `rls.md`)
- 2026-12-23 [api] (#848) A new outcome of a database function that the repo does not list in its zod enum makes the customer page answer a 400 JSON -> add it to the enum in the repo and to the outcome type in `ports.ts` in the same change, with a page test per outcome
- 2026-12-23 [db] (#850) `scripts/db/supabase-stub.sql` is part of the backup image, so any edit to it changes the image tag in the tfvars and fails `release.test.mjs` -> make a missing Supabase index inside the pgTAP test, or run `node scripts/backup/image.mjs --write` when the stub must change
- 2026-12-23 [db] (#850) two open PRs picked the same migration version -> list the migrations of every open PR again just before the push
- 2026-12-23 [ui] (#854) react-native-web always says `fontScale` 1 -> to look at large text, patch `Dimensions.get` in a throwaway story and double the font sizes in the page
- 2026-12-23 [mobile] (#854) `useRoomy()` is still true at 320 wide with normal text, where big amounts side by side are cut -> use `useWide()` for those
- 2026-12-23 [mobile] (#854) a team test failed at random in CI: its privacy check looked for a bare `555`, which a timestamp in the kept data can contain -> match the whole shape of the test phones (`555-?01\d\d`), never a few digits
- 2026-12-23 [db] (#855) in pgTAP, a count in the same select as a call that writes sees the old rows -> call the function in its own statement, then count
- 2026-12-23 [db] (#855) a mark set in the background moved `updated_at`, which "seen version" checks compare -> leave such columns out with the trigger's `when`, as invoices (B451) and estimates (B532) do
- 2026-12-23 [db] (#855) an erase with "only rows that have something" skips a row whose personal value another transaction is saving right now -> write every row, so it waits for the lock
- 2026-12-23 [storage] (#862) Supabase Storage also refuses to sign an upload link for a path that has a file (HTTP 400, body 409 Duplicate), so a retry fails before the PUT -> read Duplicate in the link answer too
- 2026-12-23 [jobs] (#863) an owner who works as a tech has `job.view_all`, so their own close on the phone (also one saved offline) still passes after the job went to another tech -> the phone needs to send the caller's own id as `techId` (new row)
- 2026-12-23 [web tests] (#863) `wait()` runs its timers in one `act`, so a read started by an effect of a timed answer lands only after one more turn -> call `settle()` after `wait()`
- 2026-12-23 [web] (#863) `techFirstName` answers "Removed person" for a tech without a name, never null -> check `techName` first when the words need another fallback
- 2026-12-24 [testing] (#877) a new test in `modules/*/application` imported the fake email sender from `integrations/`, and only `pnpm boundaries` caught it -> collect the emails in a small list in the test, as `email-footer.test.ts` does
- 2026-12-24 [mobile] (#878) a throwaway Storybook that draws an `apps/mobile` screen said "No QueryClient set": story and screen loaded two copies of TanStack Query -> point `@tanstack/react-query` at the real path (`realpathSync`) of the app's copy
- 2026-12-24 [mobile] (#878) a new test imported another feature's file past its door and only `pnpm boundaries` saw it -> run `pnpm boundaries` in the red step too
- 2026-12-24 [mobile] (#874) a function that takes `id | null` passed every test with a hook that gave null -> run the hook itself with a small stand-in for React (`tech-job/own-id-hooks.test.ts`)
- 2026-12-24 [testing] (#874) `apps/web/src/features/auth/session-owner.test.ts` hits its 5 s limit when several agents share the 4 cores (2 of 3 finished full runs, other tests each time; it passes alone) -> give that file a longer timeout
- 2026-12-24 [tools] (#874) Biome formats the spec's Markdown and disagrees with Prettier -> use `pnpm format`, not Prettier
- 2026-12-24 [mobile] (#882) Chromium saves a see-through WebP 15 to 50% bigger than `cwebp -m 6`, and `-alpha_q` under about 80 shows rings in soft shadows -> draw in the browser, save with `cwebp -alpha_q 100`
- 2026-12-24 [mobile] (#882) a vendor's own door can bring parts nobody calls (culori 76 KB, zod 53 KB) -> answer it in `metro.config.js` `resolveRequest`, with a test that reads the vendor's imports so an update can't break it unseen
- 2026-12-24 [web] (#879) a form that starts from a value read in the background must compare typed text with the value it started with, not the newest read, or putting text back still counts as unsaved -> keep the start value while something is typed (`use-estimate-editor.ts`)
- 2026-12-24 [tests] (#879) making `identity.update_business` again with more values broke pgTAP files that name its old signature -> search `supabase/tests` for the function's name and run `scripts/db-test.sh` before pushing
- 2026-12-24 [web] (#870) a Base UI radio draws a hidden `input type="radio"` beside its `role="radio"`, so a test that looks for both counts each choice twice -> leave out `[aria-hidden]`
- 2026-12-24 [web] (#870) a button that turns off during its own call loses the focus in Chromium, so a check opened by the answer has no opener -> `useOpenerFocus` gives the focus to the panel then
- 2026-12-24 [testing] (#870) "each case under half of the loop" can't hold for a loop of two -> set such a limit per test in ms
- 2026-12-24 [db] (#871) replacing `jobs.list_row` from the migration that first made it undid a later privacy fix (B435): a tech saw the saved customer name; pgTAP was green, only `own-jobs.routes.db.test.ts` caught it -> copy a function from the newest migration that defines it (`grep -n "function jobs.list_row"`), and run the module's `*.db.test.ts`, not only the new file
- 2026-12-24 [test] (#871) `md5(...)::uuid` seeds fail the API's `z.uuid()` and answer 500 -> use `gen_random_uuid()` for rows an API answer holds
- 2026-12-24 [web] (#872) `system-ui` before Inter in a font stack means Segoe UI or Roboto on Windows and Android, so Inter never shows -> Apple names, then Inter, then `system-ui`
- 2026-12-24 [ui] (#872) The cloud machine's `/etc/fonts/conf.d/56-prefer-inter.conf` maps `-apple-system`, `system-ui` and more to an installed Inter, so a browser check says "Inter" for every stack -> check fonts with a plain `FONTCONFIG_FILE` and a made-up `@font-face` name
- 2026-12-24 [mobile] (#872) Uniwind passes a `font-family` list to React Native as one family name -> one family per platform with `@variant ios` / `@variant android` in the phone's `styles.css`
- 2026-12-24 [shared] (#873) a test in `packages/shared` reads the text of the phone's `insights.ts` (`business-time.test.ts`), so the phone's own tests pass while it fails -> after moving code between files run `packages/shared`'s tests too
- 2026-12-24 [ui] (#873) with happy-dom `new URL(..., import.meta.url)` is not taken by `fs` -> `fileURLToPath(import.meta.resolve(...))`
- 2026-12-24 [web] (#873) the build finds words only in the web's `src/`; a word named in `packages/shared` is dropped or fails the build -> add the file to the scan in `scripts/words-where-used.ts`
- 2026-12-24 [tests] (#873) `pnpm verify` stops at the first package that fails -> `npx turbo run typecheck test --continue` shows every failure in one run
- 2026-12-24 [mobile] (#873) a TanStack query with `enabled: false` still returns its cached answer, so data stayed after a permission was taken away -> close the answer too, in `select`, not only the ask
- 2026-12-24 [testing] (#883) a new test file needs a code file with its name, or an `index.ts`, in its folder; `pnpm structure` refused two new ones -> in `apps/api/src` and `packages/shared/src/contract` add to the test file that is there
- 2026-12-24 [web] (#883) a saved text can be sent back as an input: Accept and pay sends the tech's old note as the reason, and the estimate form sends its old lines whole -> when an input rule gets stricter, also look for saved answers an app sends again, not only offline lists
- 2026-12-24 [db] (#886) a lax JSON path opens inner arrays in a filter, so `$[*] ? (@[2] == 55)` finds nothing in an array of arrays -> start the path with `strict`
- 2026-12-24 [testing] (#886) a caller with no business at all is 403 `no_business` before the route runs -> give an "outsider" in a route test another business
- 2026-12-24 [ui] (#886) a square before a label in a flex row takes over the row's baseline -> `self-baseline` on the label
- 2026-12-24 [db] (#886) an approved or declined estimate can have no `sent_at` (decided by hand, B385), and `order by ... desc` puts nulls first -> filter on the send date, not on `status <> 'draft'`
- 2026-12-24 [customers] (#888) the backlog row said a tech can change the email up to 24 h after the close, but no route calls that; the real hole is `customerEmail` on the close itself -> trace a security row from the route down before choosing the fix
- 2026-12-24 [testing] (#888) a changed rule in one SQL function broke three API database tests in other files (messaging, platform), which pgTAP and the module's own tests did not show -> after changing a `jobs.*` function, run all of `test:db` once, not only the files that name it
- 2026-12-24 [mobile] (#876) New job's sent toast imported the board to read it again, which made an import circle through 23 paths once the board used shared job words -> the tabs layout hands the toast the keys to read again, through their doors
- 2026-12-24 [mobile] (#876) Today keeps My schedule in memory, so a closed or moved job stayed as the next job -> pass it through `dropEarlierRow` or `showMovedRow`
- 2026-12-24 [mobile] (#876) `invalidateQueries()` of everything also reads a query with `staleTime: Infinity` again, so an offer's distance was measured each time (10 an hour) -> `staleTime: "static"`, and invalidate only the keys a change touches
- 2026-12-24 [tests] (#876) API tests near the 5 s limit time out when several runs share the machine -> run with `VITEST_MAX_WORKERS=2` and `--concurrency=1`, never raise the limit
- 2026-12-24 [mobile] (#876) Reading only some keys again after Undo left out the Jobs tab's list, so it kept showing the job as sent -> when "read everything again" becomes a list of keys, search `queryKey:` for every read that shows the changed thing
- 2026-12-24 [mobile] (#876) `features/calendar` can't import `features/job-words`: Owner job, which that reaches, imports the calendar -> `app/calendar.tsx` hands it `jobRowRoute`
- 2026-12-24 [testing] (#880) a test helper that imports `vitest` inside `src/` fails `pnpm boundaries` (`no-dev-deps-in-prod-code`) -> put it in `apps/<app>/test/*.fake.ts`, as the web does
- 2026-12-24 [mobile] (#880) `useBusinessTimeZone` in every row of a list would ask once per row each time the app comes to the front -> `useBusinessTimeZones(ids)` once for the list
- 2026-12-24 [mobile] (#880) `setQueryData` after an await puts personal data back into memory when the screen is gone -> use the updater form and write only over what is still held
- 2026-12-24 [mobile] (#881) The size line in the spec was a guess (25 KB) and the feature took 45 KB -> about 0.7 byte per character of source; estimate from that
- 2026-12-24 [api] (#884) a read added before a call broke a test that used `db.calls[0]` -> find a fake db call by its SQL name, not its place
- 2026-12-24 [db] (#884) turns kept in `next_try_at` were lost when `claim_events` sorted by `created_at` after a late wake -> test a schedule also with every row overdue at once
- 2026-12-24 [mobile] (#885) expo-notifications 58 shows a push in front by its own default handler (changelog 58.0.0), so "no handler, not shown" from older docs is wrong -> read the installed package's source before writing what a phone does
- 2026-12-24 [shared] (#885) `ApiFailure` had no `name`, so logs that keep only the error's name said "Error" -> give each own error class a fixed `name`
- 2026-12-24 [mobile] (#889) a feature's screen can be drawn in Storybook with the real hooks -> in a throwaway config, a Vite `resolveId` plugin points `../auth`, `../my-schedule` and Expo modules at one stub file, and `@tanstack/react-query` at its real path (two copies give "No QueryClient set")
- 2026-12-24 [mobile] (#889) a hook tested with a hand-made React (`own-id-hooks.test.ts`) broke when it imported another feature's door with screens -> call that hook in the screen and pass the value down
- 2026-12-24 [mobile] (#889) an error answer (500, 403, 429) was taken as "not saved", so an edit reused the job id and was silently lost -> clear a "may be saved" mark only on answers that prove it; check the order of the API's checks (a 400 for fields comes before it looks for the id)
- 2026-12-24 [mobile] (#889) after `vi.resetModules()` a test's own import is another store than the screen's -> import it again before reading it
- 2026-12-24 [git] (#890) a failed `git commit` followed by `git push` in one command pushes only the older commits, and still says ok -> check `git log -1` or join them with `&&`
- 2026-12-24 [web] (#894) a rule copied in an app can't be seen by behavior tests, as both copies answer the same -> mock `@jovi/shared` with `importOriginal`, give one rule another answer and check that the page follows it (B554)
- 2026-12-24 [web] (#894) `@jovi/shared` and `features/ui` both export an `isRefused`: shared's is about a read's answer, the web's about an error code -> check which one a file imports before swapping (B554)
- 2026-12-24 [web] (#896) `useCancel` and `useResend` knew their form only by the job's id, so an old answer closed or skipped the wrong one -> stamp each call with the opening it was sent from (`useVisit`) and act only on that one
- 2026-12-24 [web-tests] (#896) test times taken while other agents use the same cores can't be compared with an older table -> run the old and the new file one after the other in the same load
- 2026-12-24 [web] (#897) in a Playwright check a click on a `DataTable` row's open button times out: it is `pointer-events-none` and the row takes the press -> focus the button and press Enter, or click the row
- 2026-12-24 [api-tests] (#903) a new required board field broke `jobs.routes.test.ts` only in the full run: its fake database answer is untyped, so typecheck can't point at it -> grep the snake_case name of a neighbor field (`needs_you_count`) for every fake
- 2026-12-24 [db-tests] (#903) `pnpm test:db` beside other agents on one Postgres gives a random 500 in a test's setup -> look in the Postgres log for "remaining connection slots" and run that file alone
- 2026-12-24 [ui] (#895) a `StatStrip` look made for numbers with bars put the value in the bars' column when there were none, and every test passed -> look at a new prop's story in a browser before using it on a page
- 2026-12-24 [web] (#895) a refused read (400) is retried 3 times by TanStack Query, so a page that waits for the refusal stays gray for about 7 s -> decide from what is already held when you can (here: the current month), and keep the refusal as the fallback
- 2026-12-24 [ui] (#895) the picture's white numbers on `chart/kept` are 3.5:1 -> check a new text and background pair in `contrast-pairs.ts` before you follow a picture's color
- 2026-12-24 [web] (#895) TanStack Query keeps the last good data under an error, so a check of the latest error code hides refused rows only until the next 500 -> hold the refusal as the answer (`orRefused`), and drop everything else held of that business with one `resetQueries`; a code can't say which permission is gone
- 2026-12-24 [web] (#895) a refused card that waits for the month asked, dropped the month, waited and asked again without end; tests with instant answers did not see it -> a held refusal never goes stale by itself (`staleTime`), and test it with a slow answer
- 2026-12-24 [shared] (#904) `isBusinessName`, made for both apps, counted an emoji as two and took a name of control characters, unlike the API -> test a shared form rule against the route's contract (`safeParse`) over a table of odd values, as `business-name.test.ts` does
- 2026-12-25 [web] (B622) Edit job sent `customFields: {}` for a new type, so any type with a required field was always refused and no test had such a type -> a form's test needs one type with a required field
- 2026-12-25 [web] (B625) a time list that leaves out passed hours makes tests pass or fail by the clock -> set the clock in the test (`vi.setSystemTime`), never pick "a time" from today
- 2026-12-25 [web] (B623) `font-[inherit]` in Tailwind sets the font family, so a button in a title lost its weight; only a screenshot showed it -> `[font:inherit]`
- 2026-12-25 [local] the Vite dev server serves a `config.json` with no API or Supabase address and the API refuses its origin -> in a Playwright check fulfil `/config.json`, forward `/v1/**` to :8080 without `origin`, and put a session in `sessionStorage` `sb-127-auth-token`
- 2026-12-25 [db] (B627) a job's place in a list is `jobs.shown_start`, never `job_start` alone: a list, its date filter and its day group must use the same one, or a row stands under a day that its filter leaves out
- 2026-12-25 [web] (B620) a save closed the edit form before the card was read again, so a second edit started from the old card and undid the first -> put the save's answer in the query cache before you close
- 2026-12-25 [db] (B620) a company stood in for a missing name everywhere, and "Hi Oak," and "Oak M." came out -> text that shortens a person's name reads `customers.person_name_of`, all else `customers.name_of`
- 2026-12-25 [git] (B620) a pre-push hook in a worktree sets `GIT_DIR`, so script tests that make their own repo committed into this one and made it bare -> a test that runs git drops every `GIT_*` variable first
- 2026-12-25 [mobile] (B624) a door that also exports a hook or a native picker breaks every plain test that imports a word from it (`__DEV__ is not defined`) -> keep words and rules in a plain door, the hook in the feature that owns the screen
- 2026-12-25 [mobile] Metro stopped on Windows with `EINVAL ... readlink` on plain files, also in a clone outside OneDrive: OneDrive marks the files it syncs, Node's `readdir` calls a marked file a link, and pnpm's hard links made it the same file in every clone -> `packageImportMethod: clone-or-copy`, and keep clones out of OneDrive. Blaming the Node version on 2026-12-21 was wrong: a fresh install worked until OneDrive reached it
- 2026-12-25 [mobile] an invite link tapped with the app already open said "no longer works": `Linking.useURL` misses a link that came before its screen, and every test passed the token by hand -> `useLinkingURL`, and a screen test that starts from the link (`open-invite.test.ts`)
- 2026-12-25 [api] (B640) a new required answer field (`unpaid`) made the phone refuse the whole board while dev still ran the older API: Today, the time zone and the techs all said "couldn't load", with 200 in the server's log -> `response.reads` with a default for a new field
- 2026-12-25 [mobile] (B640) a `require()` picture with a width and `aspectRatio` was cropped on an iPhone and right in Storybook: React Native adds the file's own height -> size both ways from a box with the shape; `yoga-layout` in node shows the phone's boxes without a phone
- 2026-12-25 [web] (B628) an edit form compared its draft with the job as last read, so after a read behind it the old values went out as changes and undid a colleague's -> keep the record the form opened with in the draft, and compare with that
- 2026-12-24 [testing] (#899) `pnpm test:db` on a machine shared with other runs gave 500s after about 40 s in two files this change did not touch, and they passed alone -> run the failed files alone before looking for a bug
- 2026-12-24 [api] (#899) a new required key in a database answer also broke a fake answer in `src/app.test.ts`, far from the module -> grep the function's name in all `*.test.ts` when its answer changes
- 2026-12-24 [db-tests] (#900) two `pnpm test:db` runs at once on one local Postgres use up its 100 connections: random tests get a 500 or "gate: wanted 2 calls waiting" -> look for "remaining connection slots are reserved" in the Postgres log, and run `test:db` one at a time
- 2026-12-24 [api] (#900) `Result<T, E>` takes only string errors -> an error that carries data (a wait) is its own `{ ok: false, error, ... }` type next to the `Result`, as in `send-feedback.ts`
- 2026-12-24 [notifications] (#901) `week_closed` is a category with words and a switch, but no migration records it -> before promising a notification on screen, look for the code that sends it, not the category list
- 2026-12-24 [testing] (#901) a made up owner with two permissions hid that a real owner holds them all -> use `permissionKeys` for an owner in app tests
- 2026-12-24 [mobile] (#901) `refetchInterval` never fires in the node screen tests -> use `backToFront("app")` from `test/screen.fake.ts` to make a page read again
- 2026-12-24 [mobile] (#901) `storybook dev` can't draw app screens: its optimizer fails on react-native-svg's `TurboModuleRegistry` -> use `storybook build` with the throwaway config, serve the folder, and point `@tanstack/react-query` at its real path under `node_modules/.pnpm`, not the link in `apps/mobile`
- 2026-12-24 [testing] (#901) a red test imported another feature's fake, and only `pnpm boundaries` saw it, after the build -> run `pnpm boundaries` on red tests too
- 2026-12-24 [mobile] (#902) expo-router 58 holds up `navigation.dispatch(data.action)` again while `usePreventRemove` is on -> turn it off, then call the event's `repeat()`
- 2026-12-24 [mobile] (#902) a size budget from "0.7 byte per character" was far too low: +53 KB for a 35 KB budget. In Hermes `async`, object spreads and small functions cost the most; `.then` and one helper for like calls saved 10 KB -> plan a page with a form and its checks at 50 KB, and measure after the first draft
- 2026-12-24 [testing] (#902) `pnpm test:db` answered 500 in random tests: "remaining connection slots are reserved" in the Postgres log -> run it with `--no-file-parallelism` when the local server has 100 connections
- 2026-12-24 [testing] (#902) a feature door that requires its screen lazily can't run in vitest when another feature draws its card -> mock the door in that test
- 2026-12-24 [mobile] (#902) a write's answer that isn't a save moved typed text onto the newest read, so the next save passed the "changed" check and wrote over another person -> only a save moves the version typed text started from
- 2026-12-26 [mobile] (B522) Owner job can't import Tech job: `job-words` reads Owner job's routes and Tech job reads `job-words` -> the route file hands a page of one feature to the other as a prop; run `pnpm boundaries` before writing the tests
- 2026-12-24 [web] (#905) a list that waits for the business day has its own read turned off when the day is refused, so the old rows come back -> count the day's refusal as the list's (`withDay`)
- 2026-12-24 [web] (#905) TanStack Query gives a refused read status `pending` on its next try, and `placeholderData` can bring back an older query's rows -> hide copies with `useWasRefused`, never by `error`
- 2026-12-24 [web] (#905) `await invalidateQueries()` never ends under fake timers when the client tries again -> start it without waiting, then move the timers
- 2026-12-24 [ui] (#907) which stories does a small look change touch? Local fonts differ from the baselines -> render every story with the old and the new code into two folders on one machine and `diff -rq` them
- 2026-12-25 [web] (#916) `rows()` in `test/jobs-page.fake.tsx` also counts the empty state's row -> after a list empties, expect that row's words, not `[]`
- 2026-12-25 [testing] (#916) `scripts/e2e/run.mjs` is a cheap way to see a web change on a real stack -> copy it beside itself with its own ports and `LOAD_DB_NAME`, run with `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium`, delete the copy before `pnpm verify`
- 2026-12-25 [web] (#917) `resetQueries` drops a running fetch, but its `queryFn` runs on and would ask again -> check `signal.aborted` before a second ask, and read `signal` only where needed: touching it stops the fetch when its card leaves
- 2026-12-25 [web] (#918) TanStack Query pauses a mutation pressed offline and sends it later by itself, with no error -> the page's client sets `networkMode: "always"`; test offline writes on `createQueryClient`, not on a bare client
- 2026-12-25 [testing] (#922, #923) two clones running `test:db` on one Postgres use up its 100 connections, and unrelated tests answer 500 -> raise `max_connections` to 300, or rerun the failed files alone before looking for a bug
- 2026-12-25 [logging] (#922) the logger hides every field with "email" in its name, `emailId` too -> find a log line by `queueItemId` or `invoiceId`
- 2026-12-25 [api-tests] (#930) `db.signUp` already makes the `identity.users` row, so an `insert ... on conflict do nothing` with a name saves no name -> `update identity.users set name`
- 2026-12-25 [database] (#930) `jobs.tech_adds.filled` is emptied when the same value is saved again, so it can't say later who typed it -> read the `audit.log` row where `filled` gained the key
- 2026-12-25 [pgtap] (#930) a customer made by `jobs.add_own_job` has its own id, so a helper with a made-up id edits nothing and "still the same" passes -> find it by phone, and assert a change in the same scene
- 2026-12-25 [shared] (#931) a text cut with `slice` can end in half an emoji or a space -> `oneLine(text.slice(0, n))` drops both
- 2026-12-25 [web] (#941) the bell's panel is in the web's first load, now 345,456 of 350,000 bytes -> load the next thing added to the panel or shell with `import()`
- 2026-12-25 [agents] two branches of one run chose the same migration version -> give each builder its version in the brief, after the newest of all open PRs
- 2026-12-25 [mobile] two open PRs (#926, #929) made the same phone size cut, and "no bigger than its base" failed once the other merged -> look for open PRs on `metro.config.js` before planning a cut, and set the goal as room under `bundle-limit.json`
- 2026-12-25 [api] (#927) Arabic letters measured one by one are not as wide as the same letters joined, so cut lines ran out of the column -> measure text as it is drawn
- 2026-12-25 [api] (#927) `pdfkit` lays text out word by word and `fontkit` turns every run in a Hebrew or Arabic font around, also numbers -> pass `features: []` for right-to-left runs, draw left-to-right ones letter by letter
- 2026-12-25 [api] (#927) `pdfkit.font()` also takes a parsed fontkit font -> parse a large font once per process, not once per PDF
- 2026-12-25 [web] (#927) a new file in `apps/api/src/integrations/*` fails the Privacy Policy test in `apps/web` -> add it to `COMPANY_OF` in `legal.dom.test.tsx` (null for a helper)
- 2026-12-25 [deps] (#927) `pnpm add` in one package also changed unrelated Expo peer lines in the lockfile -> edit `package.json`, then `pnpm install --no-frozen-lockfile`
- 2026-12-25 [mobile] (#928) The spec asked for a "Me, Help goes to /help" test that `me-screen.test.ts` already had -> look for a test that presses the real route before adding one to `acceptance.md`
- 2026-12-25 [mobile] (#928) Several files read the phone's time zone at module load, so it stays the old one after a trip until the app restarts (`tech-job/when.ts`, `TodayScreen`, `LedgerLines`) -> read `Intl.DateTimeFormat().resolvedOptions().timeZone` when the words are made
- 2026-12-25 [db] (#937) (B669) a 30 ms read took 1.4 s: Postgres can't guess how few ledger entries are open, so it priced the plan high and compiled it (JIT) -> time a new list function on some thousand rows, and `set jit = off` when `auto_explain` shows JIT time
- 2026-12-25 [api] (#937) (B669) `pnpm structure` refused two red route tests with no source file of the same name, only seen at `pnpm verify` -> name a red test after the file the build will add, and say that name in the hand-off
- 2026-12-25 [db] (#937) (B669) a close by an owner still writes a ledger entry of 0, it does not skip it -> a list of open entries must leave out owner jobs that sum to 0, not count on "no entry"
- 2026-12-25 [shared] (#909) `.nullable()` after a new wrapper drops the field's `describe` from OpenAPI -> say it again on the input, and read the `openapi.yaml` diff
- 2026-12-25 [db] (#939) a plain `sql` function called inside another `sql` function is planned again on every call: splitting `platform.my_business_ids_with` made it 30 times slower -> write the inner one in `plpgsql` (its plan is kept), or leave out `set` on a one-line invoker wrapper so it is inlined; time old and new
- 2026-12-25 [db] (#939) a setting (`set_config`) can be set by any role, and a definer function then reads it as if the owner had set it -> when a forged value matters, use a table with no grant, keyed by the transaction id
- 2026-12-25 [mobile] (#911) TanStack Query doesn't call the same `placeholderData` function again when the key changes while old rows show, so rows of another right or business could stay -> make a new function per render (`keepRows(...)`)
- 2026-12-25 [mobile] (#911) `dataUpdatedAt` is 0 while placeholder rows show -> keep the last time that is not 0 for words like "20 min late"
- 2026-12-25 [mobile] (#911) TanStack Query offers `placeholderData` the last query that had data and skips one that failed, so old rows came back after an error card -> also check that the last view had an answer
- 2026-12-25 [testing] (#910) a field added to a contract row breaks fakes that parse answers with the contract (`apps/web/test/people-api.fake.ts`) while typecheck stays green -> run the web tests after every contract change, also when no web code changed
- 2026-12-25 [testing] (#910) `pnpm verify` does not run the `*.db.test.ts` files, so an older one that a new field broke showed only in `test:db` -> run the database tests of every module that uses a changed SQL function
- 2026-12-25 [pgtap] (#910) red tests that never ran green can hold a wrong expected value -> when only the ids differ, check the fixture's id helper before the SQL
- 2026-12-25 [database] (#910) a start that depends on the time zone (`jobs.shown_start`) has no index in its order, so the planner picks any index of the customer -> check "no full scan" and the allowed indexes, not one index
- 2026-12-26 [tooling] (#945) commitlint has no `tokens` scope -> use `ui` for `packages/tokens`
- 2026-12-26 [web] (#946) TanStack Query saves an answer a few microtasks after its `queryFn` returns, and a reset can't stop that save -> wait for `query.promise`, then reset; test it with 0 to 6 steps between the two answers
- 2026-12-26 [web] (#952) a job number typed as `#1042` under `apps/web/src`, a test's name too, fails the raw hex color test, only in the full `pnpm verify` -> leave out the sign, or use `numbered(1042)` of `test/people-panel.fake.tsx`
- 2026-12-26 [web] (#952) rows mapped anew in every render and passed to `useJobPanel` as `listed` crash the page with "Too many re-renders" -> map them in a `useMemo`, and test it with a job open
- 2026-12-26 [web] (#957) the test page fake shows the first business by id, so a "tech in business B" test signed in to A and B asks A -> sign in to B only, and assert which business was asked
- 2026-12-26 [web] (#958) a `key` on a child does not reset hooks that run above it, so business A's open check stayed over B -> call the page's hook inside the keyed component, and test a switch with each check open
- 2026-12-26 [web] (#958) asking again after a failed first read shows loading, not the error -> in a test, wait for the read to fail; don't refetch
- 2026-12-26 [mobile] (#958) the settle desk is one for the whole app and keeps the query client of the first test that signs in -> sign in after the test starts, and out in `afterEach`
- 2026-12-26 [ui] (#948, #958) `storybook dev` fails on `TurboModuleRegistry` for any story of `@jovi/ui` or app code -> a throwaway story, `storybook build`, and serve the folder
- 2026-12-26 [agents] several full `pnpm verify` or push hooks at once on 4 cores make tests hit their 5 s limit (`docs.test.ts` drift, `session-owner.test.ts`, `team/api.test.ts`), and pushes fail after 15 minutes -> one heavy run at a time: `flock /tmp/heavy.lock env TURBO_CONCURRENCY=2 ...`, in the background with a log
- 2026-12-26 [ui] (#958) a new icon name changes the picture of `components-icon--names`, and CI's `visual` fails after the PR is built -> take the new baseline from that run's `visual-report` artifact in the same PR
- 2026-12-26 [mobile] (#958) `phone-bundle` is not part of `pnpm verify`, so a phone page over the limit shows only in CI; about 23 KB are left of 5,960,000 -> measure with `scripts/phone-bundle.mjs` before the PR is ready
- 2026-12-26 [testing] (#954) a DB test with a fake API clock still depends on the database's real one, so it failed for one minute a day -> keep its times far from the database's now; to repeat such a failure, run a second Postgres and vitest with `LD_PRELOAD` of `libfaketime` and the same `FAKETIME` offset
- 2026-12-24 [mobile] (#912) Owner job can't show a closed job: its tech share read answers 409 for done and canceled, so `invoice_email_failed` opened a "couldn't load" card -> before a link leads to a screen, check that every read of that screen accepts the record's status
- 2026-12-24 [mobile] (#912) `["notificationSettings", id]` is read by the settings and by My schedule -> before a read's answer changes shape, search the app for its query key
- 2026-12-26 [mobile] (#912) A page that shows `<Redirect>` when its record changes can race with its own `router.back()` (the Tech share sheet on a closed job) and replace the page behind -> hold the Redirect while a sheet is open or the page is on its way back
- 2026-12-26 [db] (#951) (B652) a phone saved on `identity.users` answers `identity.phone_is_removed` for anyone with that number, so an outside tech's phone there could let a removed person log in by SMS -> keep the name and phone of a person with no login only in `identity.outside_techs`
- 2026-12-26 [db] (#951) (B652) a new function in `identity` can be run by `anon` and `authenticated` until it is revoked -> `revoke all on function ... from public, anon, authenticated, service_role` in the same migration, then grant; `business_isolation.sql` catches a miss
- 2026-12-26 [db] (#951) (B652) plpgsql reads `if a <> case when b then 1 end then` only up to the first `then` -> put the `case` in brackets
- 2026-12-26 [infra] (#951) (B652) `scripts/restore-check.mjs` is in the backup image, so an edit fails `release.test.mjs` -> run `node scripts/backup/image.mjs --write` and commit the tfvars
- 2026-12-26 [db] (#956) `clean_after_deploy.sql` fails when any function names `documents.paid_mark` (an old setting) -> don't reuse a retired name; run every pgTAP file after a new function
- 2026-12-26 [mobile] (#955) a phone screen can be looked at without a device: a throwaway Storybook config in `packages/ui` whose Vite plugin swaps `../auth`, `../shell` and `expo-router` for fakes renders the real screen -> use it for "looked at" lines, and 195 px wide for 200% text
- 2026-12-26 [mobile] (#955) typed text kept a draft on the page after someone else had sent it -> a refused save must drop the typed text, with a test where the draft is sent meanwhile
- 2026-12-26 [mobile] (#955) Try again kept the text as it was at the first press, and saved words the person had taken back -> an action that can be tried again reads what is typed inside the action, not at the press
- 2026-12-26 [mobile] (#955) a higher `bundle-limit.json` also fails `kept.test.ts` and `old-kit.test.ts`, which hold the number -> change all three together
- 2026-12-26 [db] (#960) `created_at default now()` is the start of the transaction, so a call that waited on a lock can look older than the row it replaced -> read "the newest" by the uuid v7 id, which is made under the lock
- 2026-12-26 [db] (#960) `hot_query_plans.sql` fails on a database where other test files ran before: rolled back rows leave the tables bloated and the planner moves -> run it through `scripts/db-test.sh`, not on a kept database
- 2026-12-26 [tests] (#959) a pgTAP test that drops a schema and replays migration files breaks with the next migration of that schema -> put a backfill in a small function, the migration and the test both call it
- 2026-12-26 [contract] (#959) a new required field in an answer turned 300 web tests red, their fakes check with `response.schema` -> search the fakes of the route (`apps/web/test`, `apps/mobile/src`) in the red step
- 2026-12-26 [database] (#959) a new foreign key to `identity.businesses` with a row for every business stops a delete by hand -> delete the new rows first in tests and runbooks
- 2026-12-26 [mobile] (#961) a feature door that loads its parts with `require` can't run in vitest -> a real-screen test mocks that door with `vi.importActual` of the hook and the component
- 2026-12-26 [mobile] (#961) pushing a tab route with the same param again changes nothing, as the tab stays mounted -> the tab reads the param once and takes it away with `router.setParams`
- 2026-12-26 [mobile] (#961) a check drawn only while it is open can be closed by the late answer of the one before it -> a part that calls back after an await first asks if it is still shown (`MarkPaidCheck`)
- 2026-12-26 [api] (#963) a key added to a route that installed apps already call can't be required -> `idempotent: "optional"` in the contract; no key works as before
- 2026-12-26 [api] (#963) the request hash depends on list order, so the same techs in another order were "another request" -> sort id lists before hashing and before picking the app's key
- 2026-12-26 [api] (B717) `onceAsCaller` stores what `work` returns, and an erase only clears answers that hold the customer's or a job's id -> return ids from `work` and read the thing after it, never a name or an address
- 2026-12-26 [security] (B717) a link that never changes and "days since the last send" together open old links again -> put the hash of the address it went to in the token, as estimates do (B533)
- 2026-12-26 [db] (B718) a new key on a view that several modules read broke 13 far tests, all found only by the full run -> after changing `jobs.*_view` or `split_percents`, run all of pgTAP and `test:db` before the PR
- 2026-12-26 [api] (B718) a new optional money field meets old apps whose form means something else ("Customer paid", tax in it) -> left out must mean what the old form meant (no tax added), never a new default
- 2026-12-26 [web] (B719) to see a screen with real data without Docker: copy `scripts/e2e/run.mjs` to a file you delete after, change its steps and take screenshots; it runs the built API and web on a local Postgres (`PLAYWRIGHT_CHROMIUM_PATH` for the browser)
- 2026-12-26 [web] (B719) a money rule changed on the job panel but not on "Accept and pay" in Money, which shows the same preview -> grep every use of `previewJobCorrection` and `amountCents` before the reviews
- 2026-12-26 [app] (B720) the close page got the job's rate from the job page's cached read, which is not there from the owner job page or from Today's next job: "not known" looked like "none" and the saved rate took its place -> pass what the opening page saw, and keep `undefined` (not known) apart from `null` (none)
- 2026-12-26 [web] (#965) a route's `validateSearch` and `session-end.tsx` pulled whole rule files (form, jobs, customers, insights: 14 kB gzip) into the first load -> keep a route's search in the feature's `url.ts`; `first-load.test.ts` checks
- 2026-12-26 [web] (#965) every page can be looked at with real data: `scripts/load/seed-plan.mjs` + `scripts/e2e/auth-server.mjs` + the built API on its own ports and `LOAD_DB_NAME`, then Playwright -> restart the API after each web build, it keeps the old `index.html`
- 2026-12-26 [ui] (#965) happy-dom's `matches()` is wrong for a list with a space inside `:not()`, `:is()` or `:where()` -> ask each part of the list on its own
- 2026-12-26 [ui] (#965) a color made of `text/primary` (shadow, veil, line) turns white in Dark -> give it a `dark:` look; `layer.test.ts` checks shadows
- 2026-12-26 [web tests] (#966) the jobs panel's time zone comes from the faked `getCalendar`, not from the table page, so a test with another zone on the page alone still read Chicago time -> set `api.answers.getCalendar` too
- 2026-12-26 [web jobs] (#967) one `useJobPanel` whose business changes drops its late failures, so a failed save would say nothing -> give a job of another business a second `useJobPanel` that keeps its business after closing (`useOtherJob`)
- 2026-12-26 [specs] (#967) an indented note under a checklist line fails `pnpm verify` (format) when it is indented by 2 -> run `npx biome format --write` on the spec folders you touch before the verify
- 2026-12-26 [mobile] (#968) `useOwnerBalances` took only `ApiFailure` codes, so a read that failed with any other error looked fresh -> use `codeOf(error) ?? "internal_error"` when a screen decides from it if it may send
- 2026-12-26 [database] (#969) a pgTAP `is()` of two `jsonb_agg` passes when both find nothing (null is null) -> give the read side a `coalesce` with other words, and see each new test fail
- 2026-12-26 [mobile] (#973) Reading the phone's zone at draw is not enough on a page that nothing draws again -> also call `useAppActive()` there; the stand-in screen of the tests draws everything again, so check `seen.appListeners` for it
- 2026-12-26 [mobile] (#974) The phone's list of saved closes takes every code it doesn't know as a refusal, so a new code from the API client would have marked closes as "not sent" -> when the client gets a new failure code, look at `stopRound` and `closeOrSave` in `tech-job/close-outbox.ts`
- 2026-12-26 [mobile] (#974) Tests used a made-up 401 code (`unauthorized`), so nobody saw that the API's real ones marked closes as not sent -> take error codes in fakes from the API or the contract, never invent them
- 2026-12-26 [ci] (#974) A new made-up password in a test failed gitleaks in CI only, and it scans every commit, so a later change of the line does not help -> use a fake value that `.gitleaks.toml` already lists
- 2026-12-26 [web] (#977) a page's own layer (`isolation: isolate`) paints over plain content before it, so a picture that starts at the top of `<main>` covered the phone's toolbar; no unit test sees it -> give what stands before the layer a `z-index`, and look at 390 px in a browser
- 2026-12-26 [web] (#977) a longer title does not change its box, so `ResizeObserver` is silent -> measure words with a `Range` in a layout effect on each render too
- 2026-12-26 [web] (#977) a query that failed goes back to `isPending` on its next poll -> to know that the first answer came, use `isFetched`
- 2026-12-26 [web] (#977) an SVG that must stretch but keep a part at a fixed height: no `viewBox`, and `style="height:calc(100% - 150px)"` on the shape
- 2026-12-26 [testing] (#977) `check-structure` refuses a test in `pages/` with no file of its name -> a test of one more case goes in the feature's root folder
- 2026-12-26 [auth] (#979) a time limit around `fetch` ends when the headers come; supabase-js then reads the body with no limit -> read `answer.clone().text()` inside the limit. On the phone too: Expo puts `expo/fetch` in place of the global `fetch`, and it also answers at the headers (React Native's own came with the body)
- 2026-12-26 [auth] (#979) an error thrown by the `fetch` given to supabase-js is "no network" to it (status 0): the session stays and the refresh is tried again, for 30 s in all -> put limits there, not around its methods
- 2026-12-26 [mobile] (#979) each `async` function costs the phone bundle some hundred bytes (three as promise chains saved 1.2 KB) -> on a tight budget write small shared helpers without `async`
- 2026-12-26 [web] (#980) an effect that watched the lookup's error never ran: emptying the phone turns the lookup off in the same render -> count what was done in render state and let the effect follow the count
- 2026-12-26 [web] (#980) "is the page refused" read from the query cache also saw the refused share of the job being closed -> leave out queries whose key names that job
- 2026-12-26 [web] (#980) Calendar and Today passed `businessId: null` to close the panel after a refusal, which also threw away what the page should still say -> close the panel with its own flag, keep the business
- 2026-12-26 [web] (#980) hiding by `state === "error"` ends when the read is asked again or its key changes -> hide what React state holds with `useWasRefused`, by business
- 2026-12-26 [mobile] (#970) every function in the Hermes bundle costs about 48 bytes on top of its code, and Expo makes one per exported name, so the `@jovi/shared` door alone took 75 KB -> count functions, not only source size, when looking for room
- 2026-12-26 [api] (#971) a new helper file in `apps/api/src/integrations/*` failed a test in `apps/web/src/features/legal` that API test runs don't show -> add it to `COMPANY_OF` there, `null` when no company gets data through it
- 2026-12-26 [mobile] (#971) a throwaway Storybook of an `apps/mobile` component failed with "does not provide an export named 'TurboModuleRegistry'" -> in its config, add that export to uniwind's `components/web/index.js` with a Vite `transform`, and point `/i18n` at a small stub
- 2026-12-26 [git] (#971, #972) `git stash` and `git merge` refuse a file added with `git add -N` ("not uptodate") -> `git add` it fully first, or `git reset -- <file>`: the file stays
- 2026-12-26 [api] (#972) a sticky button bar covers a form error on a 320 px phone, and a page with no script can't scroll to it -> give the field `autofocus` after an error and a `scroll-margin` as high as the bar
- 2026-12-26 [db] (#975) two open PRs used the same migration versions, and the other one merged first -> look at the migrations of all open PRs again right before a push, not only when the spec is written
- 2026-12-26 [db] (#975) `identity.closed_businesses` keeps only the first close and is append-only, so after a restore `platform.re_erase()` closes a reopened business again, with the old time -> B387 (undo) must change the list, not only set `deleted_at` to null
- 2026-12-26 [messaging] (#983) Resend answers 409 `invalid_idempotent_request` when a key comes back with another body, and we took it for "unavailable": 10 tries, then "failed" for an email the customer has -> read the 409's name, and keep the inbox in the key of an email whose outcome people see
- 2026-12-26 [testing] (#983, #985) `pnpm structure` and `pnpm boundaries` refuse red tests too (a test with no source file next to it, a fake imported from `integrations/`) -> run both in the red step
- 2026-12-26 [db] (#983) a new function that `jovi_api` may run turns `business_isolation.sql` red, and the item's own pgTAP file does not show it -> add it to the list there in the red step
- 2026-12-26 [db] (#985) `jsonb::text` orders keys by length, then by letter, so a test that compared it with a typed text failed -> write the expected value as `'...'::jsonb::text`
- 2026-12-26 [mobile] (B674) every screen can be drawn in a browser with made-up data: a throwaway Vite build in `packages/ui` (Uniwind and Tailwind plugins, `react-native` as react-native-web) that stubs `expo-*` and `features/auth`, and whose `api.call` makes an answer from the route's own zod schema (`z.toJSONSchema`). 48 screens in two minutes -> do it for any change that touches all screens
- 2026-12-26 [mobile] (B676) `onLayout`'s `x` counts the parent's padding already; adding it again made the words look 20 px longer and hid the street. No unit test saw it, a picture did
- 2026-12-26 [testing] (B675) `vi.resetModules()` gives a new `screen.fake`, while the mocked packages keep the first one -> hold it in one `vi.hoisted` promise
- 2026-12-26 [db] (invite phones) an invite's phone was copied to a tech with no phone, but a link can go to anyone's phone -> a contact someone else typed never becomes the person's own; ask them
- 2026-12-26 [ui] (invite phones) a class with a color the theme lacks (`border-border-subtle`) draws black and nothing fails -> look at the story, and use `border-default`, `strong` or `brand`
- 2026-12-26 [docs] (B750) a backlog row with "in progress" is wider than the second table and re-pads 600 lines -> use "blocked" with "a project thread builds it" there
- 2026-12-26 [dispatch] (#996) a db adapter wrote its own customer shape with a required name, so Accept failed for a customer with no name; every fixture had one -> reuse the contract's schema (`jobContactSchema`) and test one job with only what it must have
- 2026-12-26 [dispatch] (#996) `overflow-wrap: anywhere` split "Accepted" and "Directions" in the middle on a 320 px page, and no width check or test saw it -> look at the 320 px picture of every page with columns, and give short fixed words a smaller size there
- 2026-12-26 [tooling] (#996) a Playwright `fullPage` picture draws a sticky bottom bar in the middle of the page -> set the viewport to the page's height first, then take a normal picture
- 2026-12-26 [database] (#997) a new key in `messaging.notifications_page` broke exact key lists in three pgTAP files, one of them about reminders (`edit_time_reminder.sql`) -> after adding a key to a shared answer run all of pgTAP, not only the area's files
- 2026-12-26 [mobile] (#997) rows of a list began to show the tax while the total above a tech's own list came from another field and did not -> when a row's money changes, check every total shown with those rows
- 2026-12-26 [api] (#998) a write that can answer "nothing left" (a deleted draft) stores no id, so a repeat can't read again by the stored answer -> take the id from the request in `readAgain`
- 2026-12-26 [database] (#998) the first soft delete of a row others lock through its parent: functions that read it again under the lock got a null row, and `null <> 'draft'` falls through -> check `id is null` after each second read
- 2026-12-26 [api] (#998) a new field in a database answer broke unit tests with a hand made answer that lacks it, seen only in the full run -> give it a zod `.default()`, as `newer_email`
- 2026-12-26 [web] (#998) a shared table of actions (`invoiceActions`) feeds the phone too, so a web only action there would reach a phone with no check for it -> keep it out until the phone has its screen
- 2026-12-26 [billing] (#999) the "day is full" tests in `billing.repo.db.test.ts` leave `day_limit` at 1 for `address_search`, so tests added after them are refused as `paused` -> set `day_limit` back at the start of a new test there
- 2026-12-26 [testing] (#999) a db test took `.at(-1)` of a newest first list as "the first one saved", but `uuid_v7` ids made in the same millisecond sort by their random part, so CI was red now and then -> find the row by its id; when the order itself is tested, wait 2 ms between the saves
- 2026-12-26 [testing] (#1015) web pictures with real data: copy `scripts/e2e/run.mjs` to a throwaway file, insert jobs by SQL after `makeOwner` (`session_replication_role = replica`), log in and take screenshots at each width. About a minute, no Docker
- 2026-12-26 [mobile] (#1015) the board gives no made date, so a job with no time set can't be told from an old one -> show it even if it may show twice; hiding it loses a job
- 2026-12-26 [mobile] every closed job crashed on the phone: Hermes has no `Array.prototype.toSorted` (it has `toReversed`, `toSpliced`, `with`, `findLast`), but Node does -> the phone's tests run without it and the scan refuses it. To check any built-in, look its name up in the engine's release file (`hermes-ios` on Maven, version in react-native's `sdks/.hermesv1version`): built-in names are plain text in it
- 2026-12-26 [web] (#988) two older tests in other files pinned what a refused panel still showed, and the spec named neither -> when a spec takes something off a screen, search the tests for the old words first and list them in `shape.md`
- 2026-12-26 [db] (#988) a label about the past ("a tech typed it") asked `platform.person_can`, which says no for everyone who left -> ask the newest membership, live or ended (`identity.last_role_can`), for display only
- 2026-12-26 [mobile] (#989) an error check on a read is not enough after a 403: the query keeps the old job and shows it at the next 500 -> wrap the read in `orRefused` and read it with `unlessRefused`
- 2026-12-26 [mobile] (#989) a sheet or photo open over a refused job comes back with Try again, as its state lives in the screen -> close it when the state is no longer "ready"
- 2026-12-26 [mobile] (#990) a refusal that hides a screen's data left a note with a tech's name in the settle desk, which lives above the screens -> when a read is refused, also empty what was copied out of it into longer-lived state
- 2026-12-26 [mobile] (#990) a refusal kept as a query's error is replaced by the next failed read, and data under another key came back with it -> when the read has a shared key, empty the lists that hang on it as soon as it is refused (`refuseLists`)
- 2026-12-26 [mobile] (#990) a list has one cached copy per filter, chip or tech, and a refusal under one key left the names in the others -> `refuseLists` on the key without its filter, and a test that opens another copy with no network
- 2026-12-26 [mobile] (#990) `expo export` without `--source-maps` measures 1 MB too much -> measure the phone bundle with the flags of `phone-bundle.yml`
- 2026-12-26 [shared] (#991) the API client answered "no API URL in config" just like a lost answer (`service_unavailable`, no `status`), so `mayHaveWorked` was true for a call never sent -> mark an answer that never left the app `isUnsent`
- 2026-12-26 [shared] (#991) `{ ...init, signal }` around `fetch` drops a caller's own signal without a word -> pass it to `stopAfter` as the third argument
- 2026-12-26 [mobile] (#1000) a throwaway Storybook of phone pages stops at `@react-native-community/datetimepicker` ("Flow is not supported") -> swap it for a fake in the same Vite plugin as `../auth` and `../shell`
- 2026-12-26 [mobile] (#1002) a throwaway Storybook folder inside `packages/ui` fails the `boundaries` hook, as it imports the app -> move it out of the clone before the commit
- 2026-12-26 [mobile] (#1002) `StateCard` was one screen reader stop and `ListRow` without a press is two or three -> pass `accessible` to the row, and compare the stops of an old and a new part before the swap
- 2026-12-26 [mobile] (#1003) the spec guessed 0.7 byte of bundle per character of source and 12 KB, the build made 19.9 KB -> plan about 20 KB for a sheet with its own save and 35 words, and read the export's source map per file for where it goes
- 2026-12-26 [mobile] (#1003) a fake API route that "loses" its answer went on losing it, so a test of "the next try answers 404" never saw the 404 -> stop the loss before the second press
- 2026-12-26 [mobile] (#1003) the phone's API client sends whoever is signed in now, the web's stops by itself -> a shared save with two calls takes `isSamePerson`, and the phone passes it
- 2026-12-26 [agents] a PR whose `autopilot-running` label is taken off when it is marked ready can be claimed by the other lane's run while its CI is red (#1001) -> read the PR's labels and head again before each fix, also inside a long build
- 2026-12-26 [web, mobile] (B751) a row shown open only because of its error closed at the first good letter, with the cursor in it -> editing a row must also make it the open one, and the test types on after the refusal
- 2026-12-26 [api] (B751) an edit in place of a job type with no jobs yet could change its questions under a job being saved -> what a later call was checked against must get a new id when it changes
- 2026-12-26 [api] (app speed) with `prepare: false`, `postgres` asks the database for a query's param types on every call that has params, a hidden extra trip -> give the types (`sql.typed`), as `platform/param-types.ts` does
- 2026-12-26 [testing] (app speed) `press` in the phone test helper is a click, so a missing pressed look was never seen by a test -> use `hold` from `packages/ui/testing/phone.ts`
- 2026-12-26 [mobile] (app speed part 2) a parent that makes its groups and handlers anew at each draw redraws a whole list for one letter typed -> make them in a hook with `useMemo` and `useCallback`, `memo` the card, and test that the same objects are handed on (`jobs-typing.test.ts`)
- 2026-12-26 [shared] (app speed) `new Intl.DateTimeFormat` costs about 50 µs and lists made several for each row -> use `dateTimeFormat` and `numberFormat` in `packages/shared/src/format/kept-formats.ts`
- 2026-12-26 [web] (B781) a picture that must stand before New job showed only its sky at 1280 px and at 1920 px: the page ends at 1200 px of content while the picture hung on the window's end -> look at 390, 1280, 1920 and 2560 px, not only at the size of the design
- 2026-12-26 [web] (B781) Today can be seen with no API or log in: a throwaway Vite config that swaps `src/api.ts` and `features/auth` for fakes, with `test/board.fake.ts`
- 2026-12-26 [mobile] (B782) `SvgXml` worked in the browser and would have been undefined on a phone: `metro.config.js` leaves parts of packages out (B715) -> a new import from a package on the phone: run `node --test scripts/phone-size-cuts.test.mjs`, a browser picture does not show it
- 2026-12-26 [mobile] (#1025) a dialog inside a list row lives and dies with the row: the list is read again every 4 s, so the question could change to another tech or vanish -> the page holds the dialog, with a copy of what was pressed
- 2026-12-26 [ui] (#1025) `showLook` throws in Storybook on the web, as react-native-web has no `Appearance.setColorScheme` -> give a throwaway story an empty one to take dark pictures; use `storybook build`, as `storybook dev` stops at uniwind
- 2026-12-26 [infra] dev ran weeks on the fake file storage: an unset `*_PROVIDER` is a silent fake, and signed links to a made-up host look like success -> when a vendor goes live, set its provider in `envs/dev.tfvars` in the same PR
- 2026-12-26 [tooling] a boundary rule with no planted bad import can miss a whole folder (routes, integrations) -> add the bad import to `scripts/boundaries.test.mjs` with the rule
- 2026-12-26 [mobile] (B790) a route with `presentation: "modal"` inside a nested stack is a sheet only when that stack has a page under it; pushed from another stack it fills the screen, with its title under the iPhone's clock -> make it a full page with the top inset, or put the route in the root layout
- 2026-12-26 [mobile] (B790) expo-notifications says "denied" on Android 13+ for a phone that was never asked (`canAskAgain` is true); the fake said "undetermined", so every test passed -> read `statusOf`, and read the native source of a status before a rule rests on it
- 2026-12-26 [mobile] (#1001) `resetQueries` on a read with `initialData` brings that first answer back, so refused names could return -> write the refusal as the answer with `setQueriesData` (`dropCustomers`)
- 2026-12-26 [web] (#1001) words moved to a new file in `packages/shared/src/insights` pass every unit test and stop the web build -> add the file to `apps/web/scripts/words-where-used.ts`
- 2026-12-26 [mobile] (#1001) a read with `gcTime: 0` forgets its refusal when its page closes, while another read under it still holds the same names -> take the names out of every held copy when the refusal lands (`dropBestCustomers`), and stop reads on their way first
- 2026-12-26 [mobile] (#1001) a formatter built on every call made a screen test pass its 5 s limit on CI -> build each Intl formatter once, on first use
- 2026-12-26 [mobile] (#1001) a narrower Storybook (195 px for 200% text) hides what large text breaks at 320, as it shrinks nothing and `fontScale` stays 1 -> in the throwaway build replace `fontScale: 1` in react-native-web's `Dimensions`, then grow each text's size and line in the browser
- 2026-12-26 [db] (#1008) two clones ran `pnpm test:db` on one Postgres: 100 connections ran out ("remaining connection slots are reserved") and both sat still with no error -> run one `test:db` at a time on a shared Postgres, look at `pg_stat_activity` when it is quiet
- 2026-12-26 [db] (#1008) `pnpm test:db` takes about 9 minutes and prints nothing until the end, so a 10 minute limit looks like a hang -> run it in the background with `--reporter=verbose` to a file
- 2026-12-26 [api] (#1009) pdfkit 0.21 reads a see-through PNG with a palette under 8 bits byte by byte, not pixel by pixel, and skips unpacking an interlaced one with a clear color -> hand it an 8 bit copy (`few-colors.ts`, #1040) or leave the picture out (`picture.ts`)
- 2026-12-26 [api] (#1009) a port wrapper that copies `reader.on` once misses a later change -> pass it on with a getter
- 2026-12-26 [docs] (#1009) Biome formats tables in `.md` too, and the pre-commit hook did not catch it: only `pnpm verify` did -> run `biome check --write` on changed spec files before verify
- 2026-12-26 [api] (#1009) a new file in `apps/api/src/integrations/*` fails the web test `legal.dom.test.tsx` until it is listed in `COMPANY_OF` -> add it there (null when no vendor) with the file
- 2026-12-26 [mobile] (#1020) the phone bundle limit is in three places: `bundle-limit.json`, and the number again in `business-settings/kept.test.ts` and `shell/old-kit.test.ts` -> change all three in one commit, else the push hook stops after minutes; measure after merging `pre-develop`, as others use the room too
- 2026-12-26 [mobile] [web] (B789) a yes to "Dani is on the way, move it?" was sent without a new look, however long the question stood -> keep what the person saw with the question, read again on the yes, and ask again when it differs
- 2026-12-26 [dispatch] (#1021) a label beside an amount that never wraps split as "Custom er paid" at 320 px, and a check for cut text did not see it -> let the row wrap, with `flex: 1 1 min-content` and `overflow-wrap: break-word` on the label, and look at the picture with the largest amount
- 2026-12-26 [testing] (#1021) a test fixture closed a job for the same amount as the private quoted price, so a page that rightly shows the paid amount looked like a leak -> give each private value in a fixture its own number
- 2026-12-26 [api] (#1021) a new contract page must also go in the id list in `packages/shared/src/contract/messaging.test.ts`, and the area's own tests miss it -> run the shared tests after a new page
- 2026-12-26 [infra] (#1022) a change in `scripts/restore-check.mjs` failed `pnpm verify` at its last step: the script is in the backup image -> run `node scripts/backup/image.mjs --write` right after changing it
- 2026-12-26 [mobile] (#1028) a read with `staleTime: listStaleTime` is not asked again for 30 seconds, also in a screen test whose client has no stale time, so a refusal set up right after a first read never landed -> wait 31 seconds in the test and check that the route was asked
- 2026-12-26 [db] (#1021, #1022) other threads merged migrations with the numbers an open PR had taken, three times in one evening -> take the number right before the push that marks the PR ready, and look again right before the merge
- 2026-12-26 [web] (#1047) `taxRateQuery` answers a refusal as null, the same as "none saved", so a check of `error` never sees it -> a read that turns a refusal into a value keeps it apart (`orRefused`, `isRefused`); use `taxRateReadQuery` when the refusal matters
- 2026-12-27 [mobile] a field that starts with a value read from the API can change under an open question (parts cost more than the job) -> keep what the question was about and drop it when that changes; tests: read late, read again, and after typing
- 2026-12-27 [mobile] (B822) a route that takes a new feature door pulls in all that feature imports, so a far screen test fails to load ("Flow is not supported" from the date picker) -> mock the door in that test, as it does for the others
- 2026-12-27 [mobile] (B820) Expo Router keeps every page inside a route of its own named `__root`, so code that reads `getParent()` finds one navigator more than the layouts show; unit tests with hand-made states passed and the app did not -> open the real app once for anything that reads navigation state
- 2026-12-27 [mobile] (B823) TanStack Query never runs `refetchInterval` in a node test, as it takes node for a server, so "asked again each minute" fails and "not asked" passes for nothing -> `environmentManager.setIsServer(() => false)` before the first query
- 2026-12-26 [auth] (#1029) Supabase Auth ends all of a person's sessions without a 2-step code when they enter one -> never ask an owner for a code without telling them the phone app logs out
- 2026-12-26 [auth] (#1029) Auth 2.180 leaves a session at aal2 after its devices are deleted -> check auth.mfa_factors too, not only the token
- 2026-12-26 [auth] (#1029) no Docker in the cloud: the Supabase Auth release binary runs against local Postgres with all our migrations -> `specs/2026-12-26-2140-admin-door/spike/run.sh`
- 2026-12-26 [auth] (#1029) `auth.mfa_amr_claims.created_at` stays at the first code, `updated_at` moves with each new one -> read `updated_at` for the time of the code
- 2026-12-26 [auth] (#1029) "has a confirmed device" is not "this session's code came from it" -> join `auth.mfa_factors` on `sessions.factor_id`
- 2026-12-26 [db] (#1029) a lost connection (`ECONNREFUSED`, `CONNECTION_CLOSED`) goes through `mapDbError` unchanged, so routes answer 500, not 503; the admin door maps it itself -> decide once in `platform/db.ts` for reads
- 2026-12-26 [infra] (#1029) a change of `scripts/db-smoke.mjs` or `scripts/db/supabase-stub.sql` changes the backup image -> run `node scripts/backup/image.mjs --write`
- 2026-12-26 [testing] (#1030) with several clones testing at once, `pnpm verify` hit a 5 s timeout in an unrelated mobile test and took over 9 minutes -> rerun one package at a time (`turbo run test --concurrency=1`), and give web about 16 minutes in the background
- 2026-12-26 [web-tests] (#1031) (B516) two runs one after the other on a shared machine differed by twice the time, so "new" looked slower than "old" -> put the old files beside the new ones under another name and time both in the same run
- 2026-12-26 [web-tests] (#1031) (B516) a loop that opens a page per code or status takes 3 to 5 s under load -> `it.each`, one opening per test
- 2026-12-26 [tooling] (#1039) with other builders on the same 4 cores, `pnpm verify` and the pre-push hook fail on 5 s test limits -> run them with `TURBO_CONCURRENCY=1 VITEST_MAX_WORKERS=2`; the hook then passed in 24 minutes
- 2026-12-26 [db] (#1039) the migration version a spec named was taken by another PR before the build -> let the spec name the migration without its version, and pick the version at build time
- 2026-12-26 [api] (#1049) a new `*.db.test.ts` was put in `adapters/db` with no code file there, and an application test imported `integrations/`: structure and boundaries refused both at the commit -> put a use case's db test next to it in `application/`, and make vendor errors and fakes by shape there
- 2026-12-26 [api] (#1049) `app.test.ts` reads `app.ts` line by line and wants `logoReader` on the same line as `createFilesModule(` -> keep that call on one line when you add a dep to it
- 2026-12-26 [db] (#1050) (B661) `on conflict (business_id, phone) where deleted_at is null` fails once the partial index gets a second condition, in test fixtures too -> when a partial unique index changes, change every `on conflict` that names it in the same PR
- 2026-12-26 [db] (#1050) (B661) `jobs.board_changes` is bumped at the end in the order of the writes, so a transaction that moves two businesses' boards can deadlock with its mirror -> bump both rows in id order first
- 2026-12-26 [api] (#1050) (B661) the approved shape put a one-time code in a GET query, which load balancer logs keep -> a code or token goes in a body, or after `#` in a web address
- 2026-12-27 [db] (#1050) (B661) a guard opened by a setting plus `current_user` was forged: any role can set a setting, and inside a definer function `current_user` is the owner, so a granted door walked through -> keep the mark in a table with no grants, by transaction id (`platform.acting_person`, `jobs.copying`), and test the setting together with a granted door
- 2026-12-27 [db] (#1050) (B661) `jobs.erasing` opened every column -> a flag that lets an exception through compares the whole row with what that exception leaves
- 2026-12-27 [db] (#1050) (B661) an old copy of a function was found by its lower case `create function`; newer ones are written `CREATE OR REPLACE FUNCTION` -> before you replace a function, compare your start with `prosrc` of a migrated database
- 2026-12-27 [test] (#1050) (B661) a call that already holds the key share of a business (its idempotency key's foreign key) skips the queue at that row, so a gate there gives no order -> hold a row the call reaches later, or let the rival's own transaction be the gate
- 2026-12-27 [web-tests] (#1079) (B845) `vi.resetModules` before each page load reads every schema of `@jovi/shared` again, and each load is slower than the one before (0.2 s to 1.3 s over 100 tests) -> call `shareSharedCode()` once in a file with many `loadPage` calls
- 2026-12-27 [ui] large text looked broken in a browser only because the fonts grew and `fontScale` stayed 1, so parts that stack with `useRoomy` never did -> to see a page with large text, grow the fonts and answer the same `fontScale` in the built file
- 2026-12-27 [mobile] a save whose answer is lost may have landed: a page that reads again only after a good answer keeps the old money -> read again also after `service_unavailable`, `internal_error` and a changed job, and close when the new amount is there
- 2026-12-27 [api] (#1071) an error mapped to `AppError` hides the driver's code from `failureReason` and `last_error` -> when `mapDbError` gets a new case, check what the workers log, not only what the route answers
- 2026-12-27 [testing] (#1071) every 5xx writes two ERROR lines, "unexpected error" and the access line "request failed" -> count the lines with the reason, not all error lines
- 2026-12-27 [testing] (#1071) checks after the first failing `expect` of a red test never run -> run them with care in the green step, they may be wrong
- 2026-12-27 [db] (#1069) a function that locks rows and is called in the middle of a longer erase can break the lock order: the caller locked jobs after it -> look at what the caller locks next, not only at the function
- 2026-12-27 [db] (#1069) `on_the_way_email.sql` lists every trigger on `jobs.job_events` by name, so a new trigger there fails a test of another feature -> run the whole pgTAP suite when you add a trigger
- 2026-12-27 [api] (#1069) a `Refresh` header on the answer of a POST makes the browser load the press's own address with GET -> set it only on GET answers
- 2026-12-27 [db] (#1070) `identity.user_login_of` joins `identity.users`, so it finds no email for an admin with no business -> use `identity.admin_login_email` for admins
- 2026-12-27 [ci] (#1071) a general error added to the contract changes every route in `openapi.yaml`, so open PRs with new routes went red after it merged -> merge pre-develop in and run `pnpm contract` in each before merging it
- 2026-12-27 [agents] two items built side by side picked the same migration version -> the run hands out the versions, not the builders
- 2026-12-27 [testing] (#1086) a stand-in for the email count recorded calls, so it could not see that the real count skips a retry -> for "counted once" read the counter itself, not how often it was asked
- 2026-12-27 [api] (#1088) (B852) emails held until tomorrow went out first and used up a new day's own number -> count by the day the thing happened, not the day it is sent
- 2026-12-27 [api] (#1088) a new number of emails a day must fit Resend's 100 with codes, counted and spare -> add the sum to a test
- 2026-12-27 [db] (B855) jobs from an owner's file have amounts nobody knows; each sum turned them into $0 in another place (types, areas, returning customers, exports) -> to test a hole, import a file with gaps into a business with normal jobs, save every GET answer before and after, and compare
- 2026-12-27 [mobile] (B856) the phone's screens can be seen without a phone: build `apps/mobile/src/app` with Vite on react-native-web (stubs for expo-router and expo modules) against a real local API; `process.env.EXPO_PUBLIC_*` must be replaced one by one at build
- 2026-12-27 [web-tests] (B856) a job number like 1043 after `#` in a test reads as a raw hex color and fails `css-variables.test.ts` -> build it from the number
- 2026-12-27 [web-tests] (B855) every file in `apps/api/src/integrations/*` must be in `COMPANY_OF` of `legal.dom.test.tsx`, null for a helper
- 2026-12-27 [db] (#1091) a guard that reads a setting and compares `current_user` with a function's owner can be forged inside any definer function -> open it with `platform.open_mark` and ask `platform.mark_is_open`
- 2026-12-27 [db] (#1091) an invoker trigger that asks a mark gives 42501 to a role that may write the table but not read the marks -> make such a guard `security definer`
- 2026-12-27 [db] (#1090) erasing a person deletes only their row in `identity.user_logins`; the admin row and `auth.users` stay, so `on delete cascade` from those never runs -> personal data tied to a login needs a delete trigger on `identity.user_logins`, and a test that deletes only that row
- 2026-12-27 [db] (#1090) a delete that waits for a row lock checks again only the columns of that row, not a function or subquery that reads the table -> a clean-up job compares the row's own time column
- 2026-12-27 [api] (B855) ExcelJS can be hung, or have its prototype changed, by a small harmful .xlsx (merges, columns, defined names, hidden zip entries) -> read a stranger's file with our own reader in `integrations/spreadsheet`, ExcelJS only writes
- 2026-12-27 [db] (B855) "nobody changed it" by `updated_at = created_at` broke when a second import changed only a count -> ask `audit.log` which columns changed
- 2026-12-27 [db] (B855) right after a big write, or in a new database, Postgres has no statistics and guesses one row, so a join or a correlated `exists` over thousands of rows compared all with all (undo: 4 s or 15 s, by luck) -> collect the ids in an array first and use `= any (ids)`; time it on a fresh database more than once
- 2026-12-27 [mobile] (B858) a refusal drawn above a long form is out of sight when the button under it was pressed -> move the page to the warning; only a run in a browser against the real API showed it
- 2026-12-27 [mobile] (B858) state is too late for the second of two quick presses on Create job, which made two jobs -> a ref, as the web has
- 2026-12-27 [mobile] (B866) a feature's door that draws nothing for some data must say so before its `require`: a page tested in node can't load the part -> check the data in `index.ts`
- 2026-12-27 [db] words written about a customer or person after their erase stay for ever: `customers.erase` returns early the second time -> a function that saves free text refuses a job whose address is `erased`, and takes the lock the erase takes (`identity.lock_members`, then the job)
- 2026-12-27 [ci] (#1060) the auth stand-in runs inside the E2E runner, so a `spawnSync` there blocks it and log in answers `auth_unavailable` -> start commands with the async `spawn`
- 2026-12-27 [ci] (#1060) a new `.gitignore` rule must go in `.easignore` too, or `phone-app-variant.test.mjs` fails
- 2026-12-27 [ci] (#1060) editing a PR's body or labels restarts the browser and phone tests and cancels the running ones -> edit after they end; to fix it, put `concurrency` on the job in both files, with an `if` on the event
- 2026-12-27 [ui] (B881) a drawing beside a title was hidden when there was no room, and nobody saw it: the checks looked for "no word over a drawing", never for "the drawing shows" -> for a thing a person picks, test that it is seen at 390 px
- 2026-12-27 [db] (B883) a date filter on `jobs.shown_start` needs the same range on `job_start` or, for done jobs, `closed_at`, or it reads every job of the business
- 2026-12-27 [api] (B884) a business's saved `address_country` is always `US` (the apps write it) -> the country comes from its time zone, `countriesOf` in `integrations/maps/countries.ts`
- 2026-12-28 [ci] GitHub counts a job skipped by `if` as passed, and a job whose `needs` failed is skipped too -> require one last job with `if: always()` that compares results with the plan (`scripts/ci-gate.mjs`), never the jobs themselves
- 2026-12-28 [ci] a private repo gets 2-CPU runners, a public one 4: some API unit tests took 58 s instead of 28 s -> count minutes for 2 CPUs
- 2026-12-28 [test] tests read files of other packages (the phone's read the web's words), so `turbo --affected` alone would skip them -> add the reader in `scripts/ci-plan.mjs`
- 2026-12-28 [design] built screens go into Figma as real layers with `html_to_figma` (up to 20 `.cap` elements in one call): inline the CSS, put popovers last in their screen, and keep one screen's CSS apart from another's -> look at each section once after the import
- 2026-12-28 [git] GitHub deletes the branch when a PR merges, so `--force-with-lease` answers "stale info" on the next push -> `git fetch --prune`, then a plain push
- 2026-12-28 [ui] a picture behind a title looked fine in a small browser and "cut half of the screen" on a real iPhone -> a background fills the page and stays; look at a full-height phone, at the top, scrolled and at the end
- 2026-12-28 [ui] cards that let a drawing through fail AA at 90% (small gray words over the darkest color) -> 92%, and the test in `@jovi/tokens` goes over every color of every drawing
- 2026-12-28 [web] a class of `@jovi/ui`'s own CSS that reads tokens makes Tailwind write them all on `:root` again -> a `@custom-variant` there, plain CSS in the app
- 2026-12-28 [design] a drawing can break a rule nobody was looking at (an offer showed the street, which a tech may not see before accepting) -> read `reference/v0-acceptance.md` for each screen before asking for a yes
- 2026-12-28 [ui] buttons that wait behind a row showed as a thin blue line at the group's round corners -> draw nothing behind a row at rest (`opacity` from the row's place)
- 2026-12-28 [mobile] the real phone pages were seen in a browser in minutes: Vite on react-native-web, `expo-*` stubs made from the names the app imports, and a fake `app-auth.ts` whose `api.call` answers from the route's schema -> do it for each new page, before the reviews
- 2026-12-28 [ci] new pictures of stories made in a cloud session failed CI by 3% on text -> take `*-actual.png` of the failed run as the baseline, after looking at both
- 2026-12-28 [git] all of a pre-push check passed and the push was still refused, 7 minutes lost -> after a merge run `git fetch --prune` before the push, not after it fails
- 2026-12-28 [mobile] (B900) a page that says "nothing ahead" showed for a moment while the offers were read -> a store says `isRead`, and unknown is never counted as none
- 2026-12-28 [api] (B923) `!== null` was true for a field an older database leaves out, so all money counted as paid -> test a `nullish` answer three ways: a value, null and left out
- 2026-12-28 [ui] a story test said "Couldn't find story" for a new story: an old `http-server` on port 6007 served yesterday's build -> stop your own server before `pnpm test:visual`
- 2026-12-28 [mobile] (B902) a page test that mocks `../auth` and `../shell` fails with "No requireNativeModule export" once the page asks `useIsNewLook` -> mock `../appearance` too, `false` for the old page and `true` for the new one
- 2026-12-28 [mobile] (B903) a page test showed the wrong page for one render: the stand-in `useQuery` left out `_optimisticResults`, so a read that starts was "not reading" -> the stand-in now does as the real hook
- 2026-12-28 [mobile] (B903) a page that falls back to the copy on the phone with no connection could show a job the API had refused a minute before -> a held refusal wins over "no connection", and a refusal also drops the saved copy
- 2026-12-28 [ui] (B925) an animation that a prop starts was stopped half way when the prop went away, and the row stayed open -> a cleanup that stops a move also puts the thing where it rests; press something else during the move when you look at it
- 2026-12-28 [mobile] (B903) an old read of one job kept the customer under a 404, and showed them again when the next read had no connection: the new pages copied it -> every read with a name or an address goes through `orRefused`, and its test reads twice: refused, then offline
- 2026-12-28 [web] (B904, B905) a page that asks `useIsNewLook` broke every test that renders it with "Web config read before it loaded" -> `test/dom-setup.ts` loads an empty config for each page test; a test of a setting mocks `../../config`
- 2026-12-28 [web] (B904) a dragged row can leave the page while it is held (a poll moved it), so its `dragend` never comes -> keep only the id, read the job again at the drop, and mark the drag with its own data type
- 2026-12-28 [web] (B904) the page was seen in a browser in minutes: Vite with `apps/web/src`, a plugin that swaps `features/auth`, `api.ts` and `config.ts` for fakes, and `?k=` for the day to show; a real `dragTo` in Playwright works on it
- 2026-12-28 [web] (B905) a dialog drawn twice looked right and passed its tests, but the one on top was hidden from screen readers -> press a new dialog's buttons by role in a real browser (`getByRole`), and count the open dialogs in its test
- 2026-12-28 [web] (B905) buttons that are `disabled` for a moment when a dialog opens lose the first focus to a link under them -> `aria-disabled` while something is read
- 2026-12-28 [web] (B910) a press in a list that opens from a line (a portal) reaches the line's own `onClick` in React, though it is not inside it in the page -> `currentTarget.contains(target)` before a line acts on a press
- 2026-12-29 [web] (B913) `listBalances` has more than `Balance` (`jobs`, `settledAt`), and a function typed with the smaller type drops them -> make such a helper generic (`balanceTotals<One extends Balance>`), don't read the list again
- 2026-12-29 [web] (B915) `CustomersPanel` and `TeamPanel` render in node tests with no config loaded, so a `useIsNewLook()` inside them fails there -> the page asks for the look once and passes `isNewLook` down
- 2026-12-29 [web] (B908) a customer shows one render before their address is filled in, so a focus moved in that render landed in a field that went away -> move the focus a moment later (`setTimeout` 0) when an effect still fills the form
- 2026-12-29 [web] (B908) blocks of a day are drawn at least one line high, so what starts right after a short job is hidden under it -> `topUnder` in `@jovi/ui` draws the free spot below the block, not at the job's end
- 2026-12-29 [web] (B911) offline a query waits (`fetchStatus` "paused") with `isLoading` and `isError` both false, so a search said "nothing fits" -> an empty state asks for `data`, or checks "paused" too
- 2026-12-29 [web] (B927) a question that lived in the bar of the chosen jobs went away, with its error, as soon as the list read again -> hold a question about rows (and its call) in the page, with its own copy of the rows
- 2026-12-29 [db] (B933) a done job could suddenly have no money, and the reads that took "done" for "paid" were in five modules: reports, ask about a line, remove a tech, receipts, Insights -> when a state gets a new meaning, grep every function that names it (`status = 'done'`) and list each one in the spec
- 2026-12-29 [db] (B933) Postgres 16 with pgTAP runs in the cloud container (`pg_ctlcluster 16 main start`, stub and migrations into a database, `pg_prove -d <db>`), about 2 s for all migrations -> run pgTAP and `vitest.db.config.ts` there instead of waiting for CI; four API shards at once overload it
- 2026-12-29 [mobile] (B933) a whole phone screen draws in 6 s with `storybook build -c <throwaway config>` where a `resolveId` plugin points `auth` and the Expo modules at two stub files; the dev server fails on react-native-svg -> build it, take pictures with Playwright, and keep the folder out of the repo: the boundaries check reads it
- 2026-12-29 [mobile] (B933) the new look has its own words for Today (`day-look.ts`, `tech-day.ts`) beside the old ones, and one was missed -> a new state of a job is checked in both looks until the old one goes
- 2026-12-29 [mobile] (B948) pictures for Edan of a changed screen showed its old look, because only some pages were rebuilt -> a screen that goes into a picture is in the approved look first; a part of a page in both looks has its tests for both (`useIsNewLook` from a `vi.hoisted` value)
- 2026-12-29 [ui] the phone Jobs screens were "in the new look" by their tokens and still read as the old design next to the approved picture: other pills, sizes, lines, order of answers (B948) -> before a screen is shown, put it beside its picture in `design/` at the same width and fix every difference
- 2026-12-29 [mobile] (B909) the Calendar opens scrolled to now, so "these jobs may be old" at the top of the page was never seen -> on a page that opens further down, a warning stands over the scroll view, not in it
- 2026-12-29 [web] (B950) Today scrolled for a card nobody measured, and a grid's fixed `100dvh - 200px` was too tall after its header grew -> open every page at 1440x900, 1280x720 and 390x844 and read `scrollHeight - innerHeight`; `scripts/e2e/local-stack.mjs` serves the built web app with the real API
- 2026-12-29 [web] (B952) `position: sticky` did nothing in a `display: grid` list: a grid item sticks only inside its own row -> a list with a part that stays is a flex column. What sticks under the page's top uses `top: var(--page-top)`, which `PageHeader` measures
- 2026-12-30 [web] (B953) Today was only checked with jobs, and with none it lost the blue card and the steps; a box with `overflow-y: auto` also got a scrollbar for 2 px of an absolute label -> look at every page with no data beside its picture, and read `scrollHeight - clientHeight` of the boxes too
- 2027-01-01 [db] `team_notes_days_off.sql` looked for `2027-01` in the audit log and failed on the first day of 2027: `created_at` matched too -> a test that searches for a date looks for the whole value (`"2027-01-[0-9]{2}"`), never for a month
- 2027-01-01 [web] (B960) the first load grew by 70 kB from one `import("../notifications")`: a dynamic import of a feature's door brings the whole feature into one piece that Today also needs -> the lazy file lives INSIDE the feature, and its door exports the small wrapper
- 2027-01-01 [test] (B960) tests cut a badge's words at ", " and built titles with a separator by hand, so a change of one separator failed 90 tests in 20 files -> a test takes the words from `t()` or a shared fake (`badgeIn`, `backLink`), not from its own string
- 2027-01-01 [api] (B991) address rows sorted again by distance put the place that fits best last: Google's order is the match, and the near bias is in it already -> never sort a search provider's answers again by one field; move groups and keep its order inside them
- 2027-01-01 [web] one constant (`MAX_ESTIMATES_COUNTED`) and one route (`getExport`) kept all of `contract/analytics.ts` in the first load, 3.8 kB gzip -> build with `--sourcemap` and sum the entry by source to see what is in it, then move the one name to a file the first load already has
- 2027-01-01 [mobile] (B993) two screens stayed in the old look because each screen turns the new look on for itself -> what every page must have goes once around the app (`_layout.tsx`), not in each screen
- 2027-01-01 [mobile] (B993) the join sheet came back after joining: the session refresh shows Today again, and the invite was still kept -> forget what was used BEFORE the refresh that redraws the page
- 2027-01-01 [mobile] (B993) `Image` with `require()` keeps the file's own size and ignores `aspectRatio` -> give a picture its width and height
- 2027-01-01 [db] (B993) what a notice is about can't be read later: the job moves on and its old tech may not see it -> save it with the notice, in the change's own transaction
- 2027-01-01 [test] (B993) a part that loads in its own file made tests fail on a slow machine -> wait for it: `vi.dynamicImportSettled()` after the page shows, or its loader in `beforeAll`
- 2027-01-02 [api] (B1005) a US address found nothing for a business set up in Israel's time zone: the zone chose the only country to search -> use what we guess (zone, area) to order answers, never to leave some out
- 2027-01-02 [ui] (B1005) a failed address search looked the same as one with no answers, so nobody could tell why the list was empty -> a hidden failure needs its own words on the screen
- 2027-01-02 [ui] (B1006) a button that does a different thing after its first press takes the second press of a double press too: "On my way" also said "Arrived" when the answer was fast, and a busy flag does not help -> `doublePress()` from `@jovi/shared` where a next step takes the same place
- 2027-01-02 [mobile] (B1002) Storybook dev fails on `TurboModuleRegistry` (react-native-svg with Uniwind) -> to look at a phone screen, `storybook build` the throwaway config of B352's learning and open the static files
- 2027-01-02 [web] (B1002) the built page got 400 on every new route because `apps/api/dist` was old -> `pnpm --filter @jovi/api build` before `scripts/e2e/local-stack.mjs`
- 2027-01-02 [db] (B1002) a limit shared by two contract files made an import cycle ("before initialization") -> give a shared constant its own small file
- 2027-01-02 [db] (B1002) a CTE read once in a subquery of every row was run again for each row: 20 s on 20,000 customers -> `as materialized` for a set-returning read joined per row, and filter before a function that prices a job
- 2027-01-02 [mobile] (B1030) auth-js's `getSession` waits for a refresh and answers null with no network, so an hour after the last use the app showed log in offline -> start from `heldSession`, and only a session that is gone from the phone is a log out
- 2027-01-02 [mobile] (B1030) TanStack Query says `isPending` again when a read that never worked is asked again, so an offline note and gray rows took turns -> look at `errorUpdateCount` with the offline signal
- 2027-01-02 [web] (B1018) `vite build` failed though the types and tests passed: words of `en.ts` used only by `@jovi/shared` are unused to the build -> a shared file that names words goes in the list of `apps/web/scripts/words-where-used.ts`; build the web once before the PR
- 2027-01-02 [ui] (B1013) "I'll take it" was last in the test and second in the app: the test's data had it last by luck -> a test of an order gives the rows in another order
- 2027-01-02 [ui] (B1023) a wait for a typing pause shows nothing to who types fast, and throws late answers away -> for a list while typing: ask at once, then at a pace, and show older rows until newer ones come
- 2027-01-02 [web] (B1027) The Jobs list beside an open job is only about 415 px wide in a 1200 px window, so a part shown from `@min-[480px]` is gone there -> look at a list in 1200, 1280 and 1440 with a job open, and on a tablet
- 2027-01-02 [ui] (B1040) hour words were made in five places ("AM" in three text files), so one setting could not reach them -> `format/clock.ts` in `@jovi/shared` is the only place that words a clock; a customer's text stays AM/PM as the API never sets the choice
