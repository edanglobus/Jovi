# Shape: Exported files and the New job draft leave the phone (B489)

Two gaps the review of #713 left. An exported Excel file (customers, money) stays in the app's cache
for good, and a New job draft (phone, address) stays after sign out. Source: backlog B489,
product-spec 8.6 ("minimal phone cache wiped on sign-out"). No new screen, words, API or database change.

## Every place that writes an export file

| Place                                          | Today                                                       |
| ---------------------------------------------- | ----------------------------------------------------------- |
| History, month (`history/use-export`)          | `shareDevice.writeFile`, cache root, never removed          |
| One settle-up (`settle-ups/use-settle-up`)     | the same                                                    |
| Export ready (`notifications/use-export-file`) | `shareDevice.downloadFile`, cache root, never removed       |
| Download my data (`me/use-my-data`)            | `personFiles`, own folder, removed only by the account wipe |

The first three also open the share sheet for whoever is signed in when the answer lands, so Mike could
get Dani's file. The same guard closes that.

## Exports: one folder, one owner (`features/shell`)

- Every export goes to `cache/exports/<person>/<one folder per file>/<name>`. The same name exported
  twice never overwrites or removes the file of a sheet still open
- **Bound at the press**: the hooks ask the shell for a share device of the person signed in now,
  before the API call. `ShareDevice` keeps its shape, so `history.ts`, `settle-ups.ts` and `inbox.ts`
  don't change. Once that person left, it writes nothing, opens no sheet and throws. A write or
  download on its way removes its file when it ends. The same person back again is a new log in: also no
- **After sharing**: the file goes `SHARED_FILE_KEEP_MS` (5 minutes) after the sheet closes. Not at
  once: on Android `shareAsync` ends when the other app opens, and that app may read the file later.
  A share that fails removes the file at once, and still throws
- **Person leaves** (`onPersonLeaves`: sign out, a 401, another person signs in): the whole exports
  folder goes at once, sheet open or not. A refreshed session removes nothing
- **App start**: at module load, before anything can write, the whole folder goes: a crash, a killed
  app or a sheet that never answered. Also what older builds left: `cache/my-data` and `.xlsx` files
  directly in the cache root. Nothing else in the cache is touched
- **Account deletion**: `personFiles.remove` (already an `onAccountWipe` step) removes that person's
  folder, now with all their exports. It still throws on failure, so the mark stays
- A failed remove elsewhere never stops a share or sign out: warn with the error's name only (never
  the file name: it holds a tech's name). The next app start removes it

## Draft (`features/new-job`)

- The secure store can't list keys, so an index (`jovi.newJob.draft.index`) names the saved drafts, as
  `my-schedule/saved-reads.ts` does. A draft goes in the index before it is written; `load` adds one saved
  by an older build. Writes and wipes run one at a time; a failed remove keeps its index entry
- **Sign out** (`onSignOut`, awaited): drafts of everyone not signed in now go, in every business
- **Another person signs in**, or is signed in at app start: everyone else's drafts go
- **App start, any session**: drafts older than `DRAFT_MAX_AGE_MS` (24 h) go, also if never opened again
- **Account deletion**: an `onAccountWipe` step removes that person's drafts. The root layout must load
  this module (`import "../features/new-job"`), or a wipe owed at app start misses it
- **No save after leaving**: New job saves when it closes, and sign out closes it. A save checks, in line
  with the wipes, that its person is still signed in

## Decisions (autopilot, small and reversible)

- Session ended by itself (401): exports go, the draft stays for that same person, up to 24 h. They did
  not ask to leave, and an offline start can look the same as signed out (B495). v0-acceptance F1 says an
  unsent draft comes back
- 5 minutes, both platforms: one rule. Timers may wait while the app is in the background; then the file
  goes when the app is back, or at the next start

## Accepted risks

- An app that reads the file later than 5 minutes, or after a sign out or restart of Jovi, finds nothing
- What the other app saved is out of our hands
- A draft of an older build, of someone who never opens New job again, is in no index and stays encrypted

## Touches

`apps/mobile/src/features/shell`, `new-job`, `history`, `settle-ups`, `notifications` and `me` (their
export hook only), `apps/mobile/src/app/_layout.tsx` (one import), `apps/mobile/AGENTS.md`. No tables.
