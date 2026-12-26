# Shape: the app does not ask for location (B801)

Edan, 2026-12-26, about a location on each step for techs who work as contractors: "isnt it to personal for a tech that work
for a business as a contractor". He said yes to: location is off for everyone, the owner can turn it on per tech, the tech can
still say no. For the pilot release, the app just stops asking.

- **Now**: the phone's location is off in the app. No question before On my way, no page about location that is off, and
  nothing is read or sent: not with On my way or Arrived, and not to show how far an offer is. Also on a phone that allowed it
  before
- **How**: one constant, `IS_LOCATION_ON` in `status-point.ts`. Off, the app gets the location of a phone that has none
  ("unavailable"), a path that was already there and tested. The two pages and their rules stay for B802
- **Not changed**: the API still takes a point, as older builds send one. `app.json` keeps its permission text: Apple wants
  it for any app that has the library, and it shows only when the app asks. The privacy page says "if a tech allows it", which
  stays true for older builds and for B802
- **Accepted**: a move an older build saved offline with a point is still sent once with it. No pilot tech has such a build
- **Later (B802 to B804, after the release)**: the switch per tech, a tech closes without Arrived, and the app says that On my
  way can email the customer
