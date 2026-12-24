# Shape: the web's invite rules come from `@jovi/shared` (B554)

B480 moved the invite rules down to `packages/shared/src/invite-rules.ts` for the phone. The web kept its copies then,
because open PRs held its files (`../2026-12-23-1434-phone-team-invites/shape.md`, "Shared rules"). Those are in, so the
copies go. A refactor: no word, date, step or call changes. No API, contract, table or permission change.

## The copies, compared

| Rule                    | Web's copy                                          | Shared               | Differs in behavior |
| ----------------------- | --------------------------------------------------- | -------------------- | ------------------- |
| The contact as sent     | `ui/invite.ts` `checkContact`, type `InviteContact` | `checkInviteContact` | No                  |
| Address of the app      | `ui/use-invite.ts` `openUrl`                        | `inviteAppUrl`       | No                  |
| Ways, used one first    | `ui/use-invite.ts` `CHANNELS` and its filter        | `inviteWays`         | No                  |
| The form's list of ways | `ui/InviteBody.tsx` `WAYS`                          | `INVITE_CHANNELS`    | No, same order      |
| Expired                 | `ui/invite.ts` `isExpired`                          | `isInviteExpired`    | No                  |
| Days left               | `team/team.ts`, inside `waitingRows`                | `inviteDaysLeft`     | No                  |
| How a resend ends       | `ui/invite.ts` `UNCHANGED`, `REFUSED`, gone codes   | `resendEnd`          | No, code by code    |

So there is no difference to choose between. The approved web spec (`../2026-12-23-0045-web-invite-form-panel/`) holds as it is.

## The change

- `ui/invite.ts`: `checkContact` asks `checkInviteContact` and only adds the field's line. `resendEndText`, `inviteGoneText`
  and `isRefused` keep their names and ask `resendEnd`; they only pick words. `isExpired` and the web's `InviteContact` go
- `ui/use-invite.ts`: `inviteAppUrl`, `inviteWays`, `isInviteExpired`. `openUrl` and `CHANNELS` go
- `ui/InviteBody.tsx`: the options come from `INVITE_CHANNELS`
- `ui/index.ts`: `isExpired` leaves the door
- `team/team.ts`: `isInviteExpired`, `inviteDaysLeft`; `DAY_MS` and `NOW_STEP_MS` go
- `setup/hooks/use-setup-ready.ts`: `isInviteExpired` from `@jovi/shared`

`packages/shared` needs no change. Its door also has an `isRefused`, about a read's answer, not a code: the web keeps its
own from `features/ui`, never swap them.

## Tests

- **Pins** (green before and after): the words by code and the days by time, at the edges the old tests leave out
- **Red**: the web follows the shared rule. The test mocks `@jovi/shared` with `importOriginal` and gives one rule another
  answer; the web must show that answer. Today its copy answers instead. In a file of its own, so no other test sees the mock
- Every invite test in `features/ui`, `team` and `setup` stays as it is

## Decisions (autopilot, easy to change)

- The words stay in the web's `en.ts` (`constants-and-text.md`)
- The web shows an invite's days ("Dec 29") in the browser's time zone, the phone in the business's. That is not one of the
  shared invite rules and these pages read no business time zone, so it stays. See Out of scope
