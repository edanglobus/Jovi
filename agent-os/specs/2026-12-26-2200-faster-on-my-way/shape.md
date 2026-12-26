# Shape: faster On my way

"On my way" waited up to 5 seconds for a GPS reading before it was sent. Edan was asked on 2026-12-26 whether
it may use a place from the last 15 seconds, with the advice yes for On my way and no for Arrived. His
answer: "Go with the recommendation".

No contract, route or database change, and no native package.

## Behaviour

1. **On my way**: when location is allowed and the phone has a place at most 15 seconds old and good to 100
   meters, that place is sent at once. Else a new reading, up to 5 s, as before
2. **Arrived**: always a new reading, as before
3. **Just allowed**: in the first 15 seconds after the person allows location, in the app or in the phone's
   settings, no place the phone had is used, only a new reading (`sinceConsent`). An app opened again
   between the two can't know it. An Android phone may answer "new" with a reading up to 3 seconds old
4. **No tracking**: nothing is read between taps. The phone gives a place it already had
5. **What people are told**: the explainer (`techJob.location.body`) and the Privacy page say the 15 seconds. Someone who
   allowed it before does not see the explainer again: no tech uses the app yet, the pilot starts with this text

This replaces "one reading at the move" and "the point of that moment" of
`../2026-12-14-2355-status-gps` for On my way only.

## Not here

- Whether a contractor should share location or status at all: Edan is thinking about it
