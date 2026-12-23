# Shape: phone Team screen, invite form, ready step and waiting invite (B480)

The B480 part of `../2026-12-22-2345-invite-channels/` (approved by Edan 2026-12-22); its rules and small choices
hold here. The web half is `../2026-12-23-0045-web-invite-form-panel/` (B479): same steps, words and failures.
Pictures: `design/v4/invite-tech/phone-*.png` (Figma 392:6360). No API, contract, permission or table change, no new
library.

Today the Me tab has an "Invite a tech" row that opens a form (phone only), makes the invite with no channel and opens the
share sheet. There is no Team screen: a waiting invite can't be seen, sent again or canceled on the phone.

## Screens and routes

| Route                                     | Opens as         | Shows                                                         |
| ----------------------------------------- | ---------------- | ------------------------------------------------------------- |
| `/team/[businessId]` (new)                | page             | Team: who is waiting, then the techs                          |
| `/team/invite/[businessId]`               | `sheetOptions()` | The form, then the ready step. Get started still opens it     |
| `/team/invite/[businessId]?inviteId=<id>` | same sheet       | That waiting invite. Only its id is in the address, no person |

The Me row "Invite a tech" becomes **Team**, with the rule of today: the first business, by id, whose token has
`team.manage`, else no row. Both routes check `team.manage` for the business in the address and ask nothing without it.

## Team page

- "‹ Me", "Team", "Bright Home Services · 3 techs" (active techs; the name alone with none, "3 techs" with no name) and **Invite**
- **Waiting to join** (`listInvites`, API order): avatar, name, "By WhatsApp · 6 days left"; "By link" when `channel` is null. Expired:
  "By email · link expired" in the warning color and **Send again**. The row and Send again open the waiting invite; nothing is sent yet
- **Techs** (`listMembers`, not those who `manages`, API order): avatar, name (none: the phone; no phone either: "No name"), phone, `percentInUse`.
  Turned off: "Turned off" in the line. The rows open nothing, see Decisions
- No techs and no invites: one line and **Invite a tech**, no Invite at the top. No techs, but invites: no Techs part
- Read under one key per business (`["team", businessId]`), `staleTime` and `gcTime` 0, so names and phones leave memory with the
  page. Read again when the page comes to the front, on pull and after every invite change. The clock ticks each minute
- Loading, offline (the last read stays, with a line), failed (Try again). Any refusal or 404 of either read: "The owner manages the
  team" and nothing that was read before, also when the next read is offline: a refusal is the query's answer, not its error. The
  form's read of the default share ends the sheet the same way

## The sheet

Same steps as the web. `invite-flow.ts` holds them in plain TypeScript, like `who-takes-it/send.ts`; the screen only draws.

| Step    | Head and its link                   | Shows                                                                                                     | Main button                                               |
| ------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `form`  | "Invite a tech", Cancel             | Name, Send it by (Text first), Mobile phone or Email, Tech share, the message box                         | "Open Messages", "Open WhatsApp" or "Send email invite"   |
| `again` | The name; Close, or Back to `ready` | "Invited by email on Dec 14. The link expired on Dec 21.", Send it by, the field filled in, Cancel invite | "Send a new link", "The old link stops working." under it |
| `ready` | "Invite ready", Done                | "Did the message to Luis go out? ...", the person with "Waiting to join · works until Dec 29", the ways   | "Invite another tech"                                     |
| `ended` | The name, Done                      | Only why a resend ended                                                                                   | none                                                      |

- Checks on press, every wrong field at once, nothing sent. A typed phone and email are both kept while switching
- Tech share: "Business default" ("35% of each job, after parts"; "Of each job, after parts" when not read) or "Only for Luis"
  ("Only for them") with − and +. Default sends no `techPercent`
- The message: "Bright Home Services invited you to join the team on Servlex: <link>"; no name read: "Join our team on
  Servlex: <link>". Never who invites or the percent (#539). The box shows no real link: "…: your join link". For email:
  "Join Bright Home Services on Servlex, with a Join button"
- Under the button: "You press send there. The link works once, for 7 days."; email: "The link works once, for 7 days."
- **Cancel invite** only for a waiting invite as it was opened: the `Dialog` "Cancel Tom's invite?" with Keep invite and Cancel invite in red.
  204: the sheet closes, the list is read again. A failure stays in the dialog
- Dates in the business time zone (`useBusinessTimeZone`)

## Sending

| Way      | Call                                           | Then                                                |
| -------- | ---------------------------------------------- | --------------------------------------------------- |
| Text     | `createInvite` with `channel: "text"`, `phone` | `Linking.openURL(smsUrl(phone, message))`           |
| WhatsApp | same with `"whatsapp"`                         | `Linking.openURL(whatsAppUrl(phone, message))`      |
| Email    | same with `"email"`, `email`                   | nothing opens. `emailSent: false`: the step says so |

- `openURL` is called with no `canOpenURL` first (that one needs `app.json` changes and a new build). It refuses: the ready step says
  "WhatsApp didn't open. Try another way." and keeps every way. The phone can't see if the owner pressed send, so never "Sent"
- **Ready**: the way that was used first, then the other two, then "Copy link or use another app" (the phone's share sheet with the
  message). Text, WhatsApp and share use the same link and ask nothing from the API
- Send the email again: `resendInvite` with the same email. A way that needs the other contact: the `again` step, empty, with Back
- **A resend is never tried again with the old id** (#803). After each one the flow holds the id and link of its answer. No clear
  answer, `invite_used`, 404 or a refusal: `ended`, the old link and id are dropped and the list is read again. Only
  `already_member`, `rate_limited` and `validation_failed` changed nothing, so the old link stays
- While a call is on its way all ways and Cancel invite are off; a second press sends nothing
- The link lives only in the flow: no query or mutation cache, route, storage or log. It goes with the sheet, Invite another tech and the session
- The sheet is swiped away before the answer: nothing opens and no link shows; the list is read again. A failure, also an email that
  did not go out, then shows an `Alert` that names nobody; none when the session or access is gone

| Answer                                | The person reads                                                                                          |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 409 `already_member`                  | "This person is already on your team."                                                                    |
| 409 `invite_used`                     | "Tom already joined."                                                                                     |
| 429 `rate_limited`                    | "Too many invite emails today. Send it by text or WhatsApp, or try tomorrow."                             |
| 400                                   | "Check the name and the phone or email."                                                                  |
| Create: no answer                     | "Check your connection and try again." Safe to send again: the new invite replaces the first              |
| Resend: no clear answer               | "We got no answer, so the old link may not work. Check the waiting list in Team and send it again there." |
| Resend, cancel: 404                   | "This invite is no longer there."                                                                         |
| Any 403 or `no_business`; create: 404 | "The owner manages the team", every field and the link gone                                               |

## Shared rules (`packages/shared/src/invite-rules.ts`, new)

Moved down from the web's `ui/invite.ts` and `team/team.ts`, no words in them:

- `checkInviteContact({ channel, phone, email })`: the contact as the API takes it, or `phone_invalid` / `email_invalid`
- `inviteAppUrl(channel, phone, message)`: `smsUrl`, `whatsAppUrl` or null; `inviteWays(used)`: the three, the used one first
- `isInviteExpired(invite, now)`: the API's word or the clock's; `inviteDaysLeft(invite, now)`: rounded up after one minute off, never under 1 (#803)
- `resendEnd(code)`: null (nothing changed), `refused`, `used`, `gone` or `unsure`

`formatDate` gets `show: "monthDay"` ("Dec 29"). **The web keeps its copies for now**: open PRs 813 and 817 (and 815 for the words) hold
`apps/web/src/features/team`, `ui` and `i18n`. The words stay in each app's `en.ts` (`constants-and-text.md`), the same
sentences as the web's.

## `packages/ui` (phone door only)

- `SheetPage`: `action?` `{ label, onPress, disabled? }` at the end of the title row; its scroll keeps the field over the keyboard and takes a press
  while it is open. `TabPage`: `back?` `{ label, onPress }` above the title
- `Segmented`: `field?` as on the web (the label shows). `FormNote`: `align?` center, as on the web. `TextLink`: `tone?` danger
- `SheetPage` also has `lead?`, the sentence under the title (16, as drawn); `ListRow` has `disabled?` for the ways while a
  resend is on its way
- Large text (seen at 2x, 393 and 320 wide): `Segmented field` lets a word go to a new line, `ListRow` puts its end under the words,
  `TabPage` with `back` puts the button under the title. `Dialog`: an off red action is dimmed
- `NoteBox` (new): `title`, `children`: a calm gray box (the message)
- `ShareChoices`: the v4 look (two cards with a radio), `label?` new. − and + move out of the radio, where VoiceOver can't reach them.
  Owner job's and Job types' share sheets get the look too

## Existing tests that change

| File                               | What changes                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `team/invite-tech.test.ts`         | The Me row says Team; `shareInvite` and its words go. Its checks, share and percent lines move to the new tests |
| `shell/phone-shell.test.ts`        | `team/invite` is a sheet, no longer `modal`; `delete-account` stays                                             |
| `help/help.test.ts`                | "Go to Me, then Team, and tap Invite." The answer also drops "only for that number", untrue since B130          |
| Visual: ShareChoices and any above | A new baseline for `components-sharechoices--picks`; the others only gain stories                               |

`board/get-started.test.ts` and `team/join-invite.test.ts` stay as they are.

## Size

5,400,000 bytes is the limit and about 140,000 are left. Icons `chat`, `message`, `mail` and `link` are already in the phone's `Icon`. Keep this
under 32,000 bytes; measure with `expo export --clear --source-maps`. Never raise the limit here. The cap was 30,000: the review's
fixes (a refusal clears what was read) needed about 900 more, and #818 gives back about 250,000.

## Decisions (autopilot, easy to change)

- **Tech rows open nothing and have no chevron**, though the picture has one: the phone has no page for one tech and none is drawn.
  Share, turn off and erase stay on the web. Turned off techs are listed, so the owner sees them
- **No tab bar on Team**, though the picture has one: like every page under Me today, it opens over the tabs
- One Me row for the first business. One row per business is B476
- "Send again" stands without a chevron: the whole row opens the same sheet
- "Send it by" comes before the field also in the waiting invite: one part for both
- After a cancel finds that the tech joined or the invite is gone, the dialog's button is Close and leads to the `ended` step
- A resend on its way says "Sending a new link…" under the ways
- Rows and avatars are the shared parts: tinted 40 avatars, radius 24, the page's 16 subtitle, where the pictures have gray 32
  avatars, radius 16 and 14
- The clock runs a link out on the page; the API's `expired` always wins

## Order with open PRs

No open PR holds `features/team`. 813, 818, 820 and 822 also change `apps/mobile/src/i18n/en.ts` or `app/_layout.tsx`: change only the
`team.*` and invite lines, keep both sides in a merge.
