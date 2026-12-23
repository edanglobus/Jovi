# Shape: web invite form, ready state and waiting list (B479)

The B479 part of `../2026-12-22-2345-invite-channels/` (approved by Edan 2026-12-22); its rules and small
choices hold here. Pictures: `design/v4/invite-tech/web-invite.png`, `web-invite-ready.png`; the waiting
invite follows `phone-waiting-invite.png`. No API, contract, table or migration change (B477, B478 are merged).

Base: the Team of PR 784 (B469, `../2026-12-23-0040-web-customer-tech-panel`). Merge `pre-develop` once it
is in, before the red tests. Paths are under `apps/web/src/features/` unless they start with `packages/`.

## Whose files

| Mine                                                                                           | Not mine                                                                                        |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `team/**`                                                                                      | `customers`, `jobs`                                                                             |
| `ui/invite.ts`, `ui/use-invite.ts`, `ui/InviteBody.tsx`, `ui/ShareChoices.tsx`, their exports  | The rest of `ui` (B322 / PR 798 moves the logo, receipt and job type parts there)               |
| `setup/pages/setup-invite-page.tsx`, `setup/hooks/use-setup-invite.ts`: only the form's wiring | Setup steps 1 to 3, `setup-steps.ts`, routes, the invite page's title, subtitle and look (B472) |
| `i18n/en.ts`: `team.*`, `settings.help.a.invite`, `setUpInvite.shareHint` (goes)               | `setUpInvite.subtitle`: PR 798 makes it "Step 4 of 4"                                           |
| `packages/shared/src/phone.ts`: two link builders                                              |                                                                                                 |
| `packages/ui`: three icon names, `DrawerActions`                                               |                                                                                                 |

`index.ts` of `ui` and `@jovi/ui/web`, `en.ts`, the two `AGENTS.md` and `setup-invite.dom.test.tsx` are also
changed by PR 798: add lines next to the invite ones, keep both sides in a merge.

## The shared form

`useInvite` in `ui/use-invite.ts` holds everything; Team and setup only draw around it. It replaces the state in
`team/hooks/use-team-actions.ts` (file goes) and most of `use-setup-invite.ts`.

- In: `{ businessId, onChanged, onLost }` and, for a waiting invite, `invite`. `ui` never imports `team` or `auth`
- Out: `step`, `title`, `line`, the fields, `main` (`{ label, onPress, busy }`), `failed`, `reset`
- `InviteBody` draws the fields or the ways of the step. No head, no footer, no width of its own, so B472
  can put it in its own layout. `inviteMessage` is exported for B472's message preview

| Step    | Shows                                                                                                      | Main button                                              |
| ------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `form`  | Name, Send it by, Mobile phone or Email, Tech share, the message box                                       | "Open Messages", "Open WhatsApp", or "Send email invite" |
| `again` | Send it by, the phone or email (filled with the saved one), "The old link stops working."                  | "Send a new link"                                        |
| `ended` | Only why a resend ended, see Sending                                                                       | Done (the caller's)                                      |
| `ready` | Name and "Waiting to join · works until Dec 29", then the ways: the one used, the other two, Copy the link | Done (the caller's)                                      |

- **Send it by**: `Segmented field`. Text is picked first. A typed phone and a typed email are both kept while
  switching; only the one of the picked way is checked and sent
- **Checks on press** (`checkInvite`): name there, `toE164`, `customerEmailSchema` for the email. Every wrong field
  says so at once, and the first one gets the focus. The button is off only while sending
- **Tech share**: `ShareChoices`, moved out of `MemberDrawer` (its `Choice` pair) and used by both. "Only for Luis"
  ("Only for them" before a name) opens the stepper at the default. Default sends no `techPercent`. The radios'
  `name` comes from `useId`: the tech panel can be open under the form, and one fixed name would join the two groups
- **Default percent**: `readSplit` moves from `team/api.ts` to `ui/invite.ts` (setup needs it), under the key Team
  uses. Not read: the line has no number and the stepper starts at `DEFAULT_TECH_PERCENT`
- **Message**: "Bright Home Services invited you to join the team on Servlex: <link>" (`PRODUCT_NAME`). The business name comes
  from `myBusinessesQuery`; without it "Join our team on Servlex: <link>". Never who invites or the percent (#539).
  The box shows it with `<this page's origin>/join…`; for email it says "Join Bright Home Services on Servlex, with a Join button"

## Sending

| Way      | Call                                           | Then                                                                        |
| -------- | ---------------------------------------------- | --------------------------------------------------------------------------- |
| Text     | `createInvite` with `channel: "text"`, `phone` | `smsUrl(phone, message)`: `sms:+15125550163?&body=...` (iPhone and Android) |
| WhatsApp | same with `"whatsapp"`                         | `whatsAppUrl(phone, message)`: `https://wa.me/15125550163?text=...`         |
| Email    | same with `"email"`, `email`                   | Nothing opens. `emailSent: false`: the ready step says so                   |

- `smsUrl` and `whatsAppUrl` sit by `callUrl` in `packages/shared/src/phone.ts`, so B480 uses the same
- **WhatsApp's tab**: browsers block a tab opened after an answer. Open an empty one in the press (after the
  checks), set `opener = null`, give it the address when the answer comes, close it on a failure. A blocked tab
  (null) changes nothing: the ready step has the same ways. Text is a press on a temporary `sms:` link
- We can't see if an app opened, so the ready step always comes, with "Did the message to Luis go out? If not, send it
  again or another way." After an email that went out: "We sent the email to luis@example.com."
- **Ready, same kind of contact**: "Open WhatsApp again" and "Send as a text" are real links with the same join link; nothing is
  asked from the API. **Send the email again**: `resendInvite` at once with the same email, a new link
- **Ready, other contact** (an email for a phone invite, a phone for an email one): the `again` step with that way
  picked and an empty field, then `resendInvite`. It has a Back to the ready step
- **Copy the link**: "Copied". The browser refuses: the link shows in a read-only field to copy by hand
- After a resend, use the id and link of its answer: the old invite is gone
- One call at a time, also for a double press. `onChanged` after each success (Team reads `teamKey` again)
- The link is only in this state: no query or mutation cache holds it, and closing, Done, Skip or another business drops it. An answer that
  lands after that is not shown and opens nothing; Team still reads the list again

| Answer                  | The person reads                                                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 409 `already_member`    | "This person is already on your team." (was "This phone ...")                                                                                                         |
| 409 `invite_used`       | "Tom already joined." The team is read again                                                                                                                          |
| 429 `rate_limited`      | "Too many invite emails today. Send it by text or WhatsApp, or try tomorrow."                                                                                         |
| 400                     | "Check the name and the phone or email."                                                                                                                              |
| No answer               | "Check your connection and try again." A new invite can be sent again: it replaces the first. A resend: next row                                                      |
| Resend: no clear answer | "We got no answer, so the old link may not work. Check the waiting list in Team and send it again there." The old id may be dead, so sending again here would say 404 |
| Create: 403, 404        | Team hides all, as today (`onLost`)                                                                                                                                   |
| Resend, cancel: 403     | same (`forbidden`, `permission_denied`, `no_business`). Setup, on a resend: "The owner manages the team"                                                              |
| Resend, cancel: 404     | "This invite is no longer there." The team is read again (that read hides all if access is gone)                                                                      |

A resend that ends in `invite_used`, 403, 404 or no clear answer goes to the `ended` step: the old link and id are
dropped, only that line shows with Done, and the list is read again. Only `already_member`, `rate_limited` and
`validation_failed` change nothing, so the old link stays. While a resend is on its way every way of the ready step is off.

## Team

- **`InviteDrawer`** (new, in place of `InviteDialog`): `Drawer` from `@jovi/ui/web`, typing (`modal`), over an open tech, which
  stays. `title` and `facts` from the step, `footerNote` "The link works once, for 7 days", Cancel and the main button; ready:
  "Invite another tech" (an empty form) and Done. `startAt` the first field, `subject` the step, so the focus moves in.
  No `OverPanel`
- **`WaitingTable`** (new, `DataTable`) above the team, only with invites, in the API's order (newest first): name over phone
  or email, Share, Sent by ("Text", "WhatsApp", "Email"; "Link" when `channel` is null), Link ("7 days left", "1 day left").
  Expired: "Email, expired" and **Send again** in place of the days. Under 900 px the same facts as cards
- Days left round up, from `expiresAt` and `useNow`. A link that runs out while the page is open turns expired by itself
- **A row or Send again** opens that invite in the same drawer: the name, "Invited by email on Dec 14. The link expired on Dec 21."
  ("works until ..." for a live one), the `again` step, and **Cancel invite** (destructive). Nothing is sent before "Send a new link"
- **Cancel invite**: `Dialog` (`alertdialog`, `@jovi/ui/web`): "Cancel Tom's invite?", "The link stops working. You can invite Tom again."; "Keep invite", "Cancel
  invite". 204: closed, out of the list. A failure stays in the dialog
- `teamRows`: members only. `TeamTable` loses the "Invite" column and the note about invites; the first tech line stays. The rest of the table and
  the header line are B348
- `team/api.ts` gets the `cancelInvite` call; `createInvite` and `resendInvite` are called in `ui/invite.ts`

## Setup's invite page

Same card, title, subtitle and Skip; `InviteBody` inside, one submit button with `main.label`, then the ready step with Done. Skip, Done and
no business go to `/`, as today. It has no list, so no cancel. The B472 look comes later without touching `ui`.

## `packages/ui`

- Icon names `chat` (`message-circle`), `mail`, `link` in `icons/names.ts` and both `Icon.tsx` (B480 needs them too)
- `DrawerActions` in `DrawerParts.tsx`: rows with an icon, words and a chevron, each a button or a link (`href`, `newTab`)

## First load

About 345,970 of 350,000 bytes, and PR 798 grows it too. Every word of `en.ts` is in it: drop the unused `team.invite.*`, `team.link.*`, `team.sent`,
`team.status.invited` and `team.column.sent` keys, reuse `team.member.*` for the share, and keep this item under 1,500 bytes more.
The form and `DataTable` must stay in the lazy files of Team and setup. Measure after the last merge; never raise the budget here.

## Existing tests that change

| File                                       | What changes                                                                                                                                                                                                                                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `team/pages/team-page.dom.test.tsx`        | Rows are members only and invites are in the waiting table; the whole "team page invite" part: `Mobile phone`, share picked not typed, button on with its lines, `channel` in the body, ready step for the link dialog, new error words. The permissions part only through `fill()` and the button's name |
| `team/team.test.ts`                        | Invite rows move to tests of the waiting rows; the header line stays                                                                                                                                                                                                                                      |
| `team/hooks/use-team-actions.dom.test.tsx` | Moves to `ui/use-invite.dom.test.tsx`: the token leaves the cache on close, same rule                                                                                                                                                                                                                     |
| `team/api.test.ts`                         | `readSplit` import only                                                                                                                                                                                                                                                                                   |
| `team/tech-panel.dom.test.tsx`             | "Invite a tech over an open tech": finds the form by "Mobile phone", and is over the panel as an open `aria-modal` dialog, not by an inline `z-index`                                                                                                                                                     |
| `team/no-share-choice-copy.test.ts`        | Must pass unchanged                                                                                                                                                                                                                                                                                       |
| `ui/invite.test.ts`                        | Form shape (channel, email, `ShareChoice`), bodies with `channel`, error words; the typed percent checks go with the field                                                                                                                                                                                |
| `setup/setup-invite.dom.test.tsx`          | Fields, button name, share picked, `channel` in the body, ready step, moved names in "team keeps working". Skip, business choice (B291), reload and colors stay                                                                                                                                           |
| `settings/pages/help-page.dom.test.tsx`    | "works for 7 days" is "works once, for 7 days"                                                                                                                                                                                                                                                            |
| `packages/ui` door and icon name tests     | The new names                                                                                                                                                                                                                                                                                             |

`test/people-api.fake.ts` answers `resendInvite`, `cancelInvite`, `listMyBusinesses`.

## Differences from the pictures and the parent

- The members table, search and "Who works with you and what they earn." are B348
- The web pictures have no waiting invite and no Cancel invite: from the phone's picture
- Parent small choice "text, WhatsApp and copy reuse the same link": true for the same contact. An email invite sent on by text needs a phone, and
  an invite has one contact, so that is a resend with a new link. The list then says the truth
