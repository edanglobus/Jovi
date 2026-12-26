# Shape: an answer that lands after log out is dropped (B697)

The web's `getApi()` drops an API answer that comes after its session ended (B390), so it reaches no saved read, file or next step of
the next person. The phone's `api` hands it on. The security review of #918 (B604) asked for the same on the phone. No route, table,
screen or new word.

## The rule, as on the web

- One **run** is one person's time signed in. It ends at a log out, a 401 for the current token, or when someone else signs in. A
  refreshed token keeps it, and a log in from nobody does not end one
- A call remembers its run. When the run is over once the answer comes, OK or not, the call answers `session_ended` and no `status`
- A 401 is still answered as a 401 only to the call whose own token ended this run, as on the web. Any other late 401 is dropped too: a
  call that went out with no token gets 401 `not_signed_in`, and as a refusal that would lose a close
- A call that still waits for its token when the run ends sends no token, so never the next person's
- The offline bar still hears if there was a network

## What must not get lost

A dropped answer looks like a lost one: a write may have landed. The phone keeps moves, closes and photos in a list per person, and
today every unknown code there means "refused". So in `features/tech-job/close-outbox.ts`:

- A close or move whose answer was dropped is saved in the list of the person who sent it, with the same key, as with no network
- A round stops at `session_ended` and at the API's two 401 codes, `not_signed_in` and `token_invalid`. What it was sending stays waiting
- Each person has one queue until the app closes, also when someone else signs in between. So a late save lands in the list its person
  sees when they come back, and one wipe reaches it. No screen shows another person's queue
- After the wipe of a deleted account its queue takes no more saves
- A photo's upload that ends after its person left does not go on to "finish" as someone else

The delete of the account (B324) keeps its real answer: the phone owes that account a wipe, by user id, and the delete screen already
stops for another person. The answer holds no more than a date and the ids of that person's closed businesses.

## Where

| Part                                | Change                                                       |
| ----------------------------------- | ------------------------------------------------------------ |
| `features/auth/app-auth.ts`         | `api` knows its run, on `onPersonLeaves` from `@jovi/shared` |
| `features/tech-job/close-outbox.ts` | The lines above; the one queue is in its hook                |
| `features/who-takes-it/send.ts`     | No late alert once the person left                           |

## Autopilot default (Edan can change)

- A close pressed right before a log out is kept for that person, also when they chose "Sign out and drop them" while it was on its way
