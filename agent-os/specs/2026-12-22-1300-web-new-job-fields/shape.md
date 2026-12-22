# Shape: Web New job gets the phone's missing fields (B366)

The phone's New job has Urgent, an apt note, a lead source and notes for the tech. The web drawer
(B156) sends none of them. This adds them, with the phone's words and rules. Parent:
`agent-os/specs/2026-12-22-0900-ux-review` (small fixes). No route, contract, database or
permission change: `createJob` already takes every field.

## The fields

| Field (phone's words)                                                         | Where in the drawer         | Sent as                              |
| ----------------------------------------------------------------------------- | --------------------------- | ------------------------------------ |
| "Apt, gate, parking", placeholder "Apt 4B · buzz 4B · street parking"         | Customer card, last         | in `address`: `<street> · <note>`    |
| "Urgent", with "Techs see a red Urgent tag"                                   | Job card, after When        | `urgent`, always, `false` by default |
| "Where did they find you?": Google, Yelp, Repeat, Referral, Other             | Job card, after Urgent      | `leadSource`, left out when not set  |
| "Notes for the tech", one line as on the phone                                | Job card, last              | `notes`, trimmed, left out if blank  |

- All four are optional. The lead sources are the fixed list `leadSources` in `@jovi/shared`, the
  same for every business. Pressing the chosen one clears it, as on the phone
- **Limits** stay in the API (`address` 300 with the apt note, `notes` 1000). The phone has no limit
  of its own, so neither has the drawer: the API's message shows under Address or Notes
- **Order**: the phone's, except that Who gets it stays the last card. The phone puts it between When
  and Urgent. The drawer keeps its three approved cards, and product spec F1 and the approved drawer
  `design/web/new-job/new-job-new-job-drawer.png` both put the lead source before Who gets it
- **Look**: today's kit. Text inputs are `TextInput`, the lead source is `ChipGroup`, Urgent is a
  checkbox row with the `choiceRow` look. Nothing new is drawn: B380 makes the form short

## Code

- `packages/shared/src/address.ts` (new, exported from `index.ts`): `addressWithNote(street, note)`,
  the phone's joining rule moved down from `toCreateBody`. Both apps call it. The phone's behavior
  and its tests don't change. #665 and #666 share only `index.ts` with this (a hot file)
- `apps/web/src/features/new-job/form.ts`: `aptNote`, `urgent`, `leadSource` and `notes` in the
  draft, in `emptyDraft` and in `toCreateBody`. `asDraft` fills a **missing** one with its empty
  value, as it does for Length; one of the wrong type still makes the draft unreadable. The storage
  key does not change
- `components/NewJobDrawer.tsx`: the four fields. `apps/web/src/i18n/en.ts`: the words. The lead
  source names are there already (`jobs.detail.source.*`): use them, no second copy
- `apps/web/AGENTS.md` and the header of `form.ts` list the drawer's fields: update them
