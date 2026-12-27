# HTTP Contract (REST, contract first)

Why: `agent-os/decisions/0012-rest-contract-first.md`. Spec: `specs/2026-12-13-0000-api-contract`.

## Contract first

1. **Contract**: add or change the route in `packages/shared/src/contract/` with `defineRoute`
   (one file per module, spread into `apiRoutes`). Run `pnpm contract`; commit
   `apps/api/openapi.yaml` with it. The PR diff of that file is the API review
2. **Red**: route tests call the app (`createApp(deps).request()`) and use the same schemas
3. **Green**: build it with `mountRoute(app, contract, handler)` from `platform/http`. Never
   `app.get/post` directly for an API route

CI fails when the committed `openapi.yaml` differs from the contract, when the app serves a
route the contract lacks (or the other way), or when `contractProblems()` finds a broken rule.
Docs: `pnpm dev`, then http://localhost:8080/docs (only with `API_DOCS=on`, as in `.env.example`; never in a deployed environment).

## Resources and paths

- Nouns, plural, kebab-case: `/v1/jobs`, `/v1/job-types`. Params `{camelCase}`: `/v1/jobs/{jobId}`
- Nest only for ownership, one level: `/v1/jobs/{jobId}/parts`. Otherwise filter: `/v1/jobs?techId=`
- An action that is not plain CRUD is a sub-resource verb with POST: `POST /v1/jobs/{jobId}/close`,
  `/accept`, `/cancel`. Never `?action=` or `/v1/closeJob`
- `id` (operationId) is camelCase verb + noun: `listJobs`, `getJob`, `createJob`, `closeJob`
- Fields are camelCase JSON. Ids are UUIDs. Times ISO 8601 UTC (`...Z`). Money `...Cents` integers

## Methods and status

| Method | Use                           | Success                        |
| ------ | ----------------------------- | ------------------------------ |
| GET    | read one or a list, no change | 200                            |
| POST   | create, or an action          | 201 with the new thing, or 200 |
| POST   | queue slow work (B173)        | 202 with the queued thing's id |
| PATCH  | change some fields            | 200 with the whole thing       |
| PUT    | replace a whole settings doc  | 200                            |
| DELETE | soft delete                   | 204, no body                   |

## Access

- Every route says who may call: `"public"` (only outside `/v1`, e.g. `/health`), `"signed_in"`
  (any signed-in person, rare) or one `PermissionKey` (the normal case, 8.6 deny by default)
- `/v1/*` always runs `auth` (Supabase Bearer JWT). Auth errors: 401 `not_signed_in`,
  `token_invalid`; 403 `no_business`, `permission_denied`; 503 `auth_unavailable` (retry, don't sign out)
- `"signed_in"` callers may have no business: a route that touches business data always names a
  permission key. One exception: the caller's own records (notifications, their settings) use `"signed_in"`
  plus `assertMember(caller, businessId)` (404 when not a member); the database still keeps each
  person to their own rows (B21). A second one: a business catalog every member reads (job
  types, B12) uses `"signed_in"` plus `assertMember`, and its definer function checks
  `platform.my_business_ids()` live. A third: reading job files (B170) is "see jobs", all or
  own only (8.6), which no single key holds: `"signed_in"` plus `assertMember`, and the definer
  function asks the door `jobs.file_access` live
  A fourth: feedback (B327) any member sends: `"signed_in"` plus `assertMember`, and the definer
  function checks `platform.my_business_ids()` live
- A list across the caller's businesses (ADR 0010: notifications, job search) uses `"signed_in"`
  plus `noBusinessCheck`, `assertMember` on an optional `businessId` filter, and a definer
  function that scopes each business by the caller's live actions. List its 403
  `permission_denied` (turned off after the token was issued) in `errors`: `errorsOf` adds 403
  only for permission routes
- A row the caller may not see is 404, not 403 (don't reveal it exists)

## Input, output, errors

- `mountRoute` checks in this order: access (401/403), `Idempotency-Key`, then input (400). A caller
  learns nothing about input before access passes
- Params, query and body are zod schemas in the contract; `mountRoute` parses them. Bad input is
  400 `validation_failed` with `details`
- Handlers get input already parsed. A `ZodError` that reaches the error handler is a 500 on every
  route, plain pages too (B742): our data is wrong. Only who reads the caller's input makes a 400:
  `mountRoute`, or `safeParse` and `validationFailed(...)`
- The answer is parsed by the response schema: fields not in it are dropped, a wrong shape is 500.
  Response schemas are plain `z.object`s: no `looseObject`, `catchall`, `record` or `any`, which
  would let every field through
- `response.reads` (optional) is what the apps' client checks the answer with instead of `schema`, so
  an older app can live with a value it does not know (B511). The API and `openapi.yaml` use only
  `schema`: the API stays strict
- The answer is checked after the handler ran, so a wrong shape on a write is a 500 after the save.
  Route tests always check the answer; a write the app may retry is `idempotent`
- The apps' client (`createApiClient`) waits 35 s (`API_LIMIT_MS`) for the token and for the answer, each, and 120 s
  (`BODY_LIMIT_MS`) for a good answer's body, then answers `service_unavailable` with no `status`, as with no
  network (B604): a write may still have worked, so its words never say that nothing was sent or saved
  (`ui.noAnswer` on the web, `common.noAnswer` on the phone). Cloud Run ends a request at 30 s
  (`infra/terraform/modules/api-service`): change it and the 35 s together
- A call outside that client has its own limit, with `stopAfter` of `@jovi/shared` (B696): a file's PUT to Storage gets
  `uploadLimitMs(bytes)` (35 s and 1 s more for each 8 KB), a Supabase call 10 s on the web and 30 s on the phone. Never a bare `fetch`.
  `fetch` answers at the headers, also on the phone (Expo's own `fetch`): read the body inside the limit too.
  A caller's own signal goes in as the third argument: put in `init` beside the limit's, one replaces the other (B732)
- `mayHaveWorked(answer)` of `@jovi/shared` says if a failed write may be saved. False when nothing was sent: the client's own check
  failed, or config has no API URL (`isUnsent`)
- Errors: the one body `{ error: { code, message, requestId, details? } }` (`standards/global/errors.md`).
  List each route-specific code in `errors: [{ status, code, when }]`. Common codes (400, 401,
  403, 413 for a body over 256 KiB, 500, 503) are added by `errorsOf` in `contract/openapi.ts`. A lost database is
  503 `internal_error` on every `/v1` and `/auth` route (B844): a write may be saved, so a retry sends the same `Idempotency-Key`

## Lists

- Query `?limit=` (1-100, default 25) and `?cursor=` (`pageQuerySchema`), answer
  `{ items, nextCursor }` (`pageOf(item)`), `nextCursor: null` on the last page. No page numbers
- A list that is always a handful (open offers) may answer without a cursor when `shape.md` says why
- Filters are plain query fields (`?status=open&techId=`). A list filter is one comma-separated value
  (`?status=open,closed`), never a repeated key (only the first is read); sort with `?sort=createdAt` / `-createdAt`
- A search whose text can be personal (phone, name) is `POST /v1/<things>/search` with the
  filters, `limit` and `cursor` in the body, so they stay out of URLs and logs (`searchJobs`)

## Money and once-only actions

- Routes that move money or must not run twice set `idempotent: true`. The caller sends a new
  `Idempotency-Key` UUID per action and the same one on retry; missing or not a UUID is 400
  `idempotency_key_required`. Keys are scoped by business and user (`platform.idempotency_keys`)
- A route that got its key after apps were installed is `idempotent: "optional"` (B698): no key works
  as before, a key that is not a UUID is 400, and the apps' client always sends one
- A page with no script has no key (B656, `/j/{token}/close`): the record's status, read under its lock,
  lets the action through once, and the press sends back the numbers the person saw. Other numbers now: 409
  and the page asks again
- The repo claims the key in the action's own `asCaller` transaction (`platform/idempotency.ts`).
  A repeat never runs the action again; the same key with another request (`requestHash` of route,
  params and body) is 409 `idempotency_key_reused`. To refuse, throw inside the work: the rollback
  drops the key too, so the caller can fix and retry (B16)
- The answer holds details the caller may lose the right to see (a person, an address, a note,
  money): use `onceAsCaller` (B407). A repeat runs `readAgain`, which reads the row as the caller
  and takes only ids from the stored answer: it may answer newer data, 404 once the access is gone
  or 403 without the action. A person who is not a member now gets 404. Refuse with
  `throw new Refused(code)`
- Else use `onceOnly`: a repeat returns the stored first answer

## Caching (B179)

- Every `/v1` and `/auth` answer, errors too, is `Cache-Control: no-store`, unless the route sets
  `revalidate`: then `mountRoute` sends a weak `ETag` (hash of the JSON) with the
  `Cache-Control` that value names and answers 304 on a match, only after access and the handler ran
- `revalidate: "private, no-cache"` lets the browser keep a copy; use it only when the answer
  holds no people's details. Names, phones or addresses: `revalidate: "no-store"` (nothing left
  on a shared computer's disk after log out). The browser then keeps no ETag and never sends
  `If-None-Match`, so the web app gets no 304 there; the ETag is for clients that keep the tag
  themselves (a later phone client)
- Mark `revalidate` only on `get` reads that rarely change (job types, business details, team).
  Never on money, ledger, balances or permission reads (`contractProblems` refuses non `get`)
- The apps hold a read (`staleTime: HELD_READ_MS`) only if it holds no memberships, permissions
  or money: job types yes, team no
- JSON of 1 KiB or more is gzipped (`gzipJson` in `createApp`); files and streams are not

## Pages (HTML, no login)

- For people with no app and no login (email unsubscribe, B125; receipt, B126; estimate, B333; a job's link, B654). `definePage` in
  `packages/shared/src/contract/page.ts`, listed in `pageRoutes`; not in `apiRoutes` or
  `openapi.yaml`. Paths outside `/v1` and `/auth`, kebab-case; the app serves exactly
  `apiRoutes` + `pageRoutes` (drift test)
- GET never changes anything (mail scanners open links); a form POST to the same path does.
  Body at most `MAX_PAGE_BODY_BYTES`. A link token is opaque: encrypted, or random with only its hash saved
  (`/j/`). No personal data in the URL, and the access log keeps the route pattern only
- Every answer is HTML with `no-store`, `no-referrer`, `noindex` and a `default-src 'none'`
  CSP; text is escaped; a down database is a 503 page (`orDownPage`), not JSON.
  The shell, headers, form reader and 503 page are in `platform/http/public-page.ts`: reuse them
- A page with more than one press (`/j/{token}`) posts each to its own path under the link, and a press that
  worked answers 303 back to the link (`seePage`), so loading again never repeats it
- A page tied to one browser keeps a `__Secure-` cookie (`HttpOnly`, `SameSite=Lax`, on its own path), set by GET
  only; the database holds its hash. Refuse a press by `Sec-Fetch-Site`, never by `Origin` (`hono/csrf`): our
  `no-referrer` makes browsers send `Origin: null` on our own form

## Versions

- All business routes under `/v1`. Adding a route, an optional field or an answer field is fine
- Removing or renaming a field, making a field required, or changing its meaning is breaking:
  it needs `/v2` for that route, and old app versions keep working on `/v1`
- A new required answer field breaks a new app on an older API (a phone build before the deploy): give the
  route a `reads` with a default for it, as `getBoard` does for `unpaid`
- A new value in an answer's enum breaks old apps (the whole answer fails), unless the route's
  `reads` takes values it does not know, as `listNotifications` does
