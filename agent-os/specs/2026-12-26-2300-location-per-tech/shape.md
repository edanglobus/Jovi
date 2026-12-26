# Shape: location per tech, and closing without Arrived (B802 to B804)

Edan, 2026-12-26, on techs who work as contractors: "isnt it to personal", and yes to this plan: location is off for everyone and
the owner turns it on per tech, the tech can still say no; On my way and Arrived help but are not a must; the app says why On my
way is worth a tap. Other apps: Workiz can't turn it on for subcontractors at all, Jobber saves it only at some taps and only if the
worker allows it. Follows B801 (`../2026-12-26-2200-no-location-question`), and uses `../2026-12-26-2200-faster-on-my-way`.

## B802 Location per tech

- **Owner**: a switch on the tech's page (phone: one Save with share and notes; web panel: saved at once). `memberships.location_on`, off for
  everyone, also after leaving and joining again. Route `setMemberLocation` (`team.manage`)
- **The database decides**: `jobs.move_status_as` saves a point only while the switch is on for the person who taps, so an older
  app that still sends one saves nothing
- **Tech**: off, the app never asks and never reads, not for an offer's miles either. On, the next On my way shows the
  page first, also when the phone allowed location before: another business may have it, this one was not agreed to
- **Their answer is kept** on the phone, per person and business. Continue asks the phone. Don't share, or Continue without on "Location is
  off", counts as no: never asked again. Me has a row per business that has it on, to change it
- The yes stands for that business until they change it in Me, also when the owner turns the switch off and on again
- **The switch is read with the businesses' names**: with no network at start it is not known, so it counts as off and that
  step has no place. An offer's miles need the switch too, and the database checks it. The page says so, as offers are read with no tap
- **Turned off, left or erased** ends the switch: who comes back starts with it off
- **The owner is not told** about a no: a job's steps just have no place. Nothing shows places to the owner yet (a later item), so the words say "saves", not "you see"

## B803 A tech closes without Arrived

- `jobs.can_close_done` allows accepted, on the way and arrived for everyone who may close that job. No made up times (as B508)
- **Review request**: goes out when the tech who did the job closes it, from any step, as today every close of a tech sends one. An owner's
  early close still sends none (#770), also on a job they do themselves
- **Phone**: Close job is a quiet button under the job until Arrived, where it is the main one
- A job by link (B656) still closes from Arrived: its page has one button at a time

## B804 Why tap On my way

- An accepted job says "On my way emails the customer that you're coming" when that email would go out: an email is saved and
  not unsubscribed, and the business has the postal address each customer email needs. The API answers yes or no, never the address. Always no on a job the tech added: it would tell whether the
  business knew the customer (B435)

## Contract

| Route               | Change                                                                             |
| ------------------- | ---------------------------------------------------------------------------------- |
| `setMemberLocation` | New: `POST /v1/members/location` `{businessId, userId, locationOn}`, `team.manage` |
| `listMembers`       | `locationOn`, missing from an older API: off                                       |
| `listMyBusinesses`  | `locationOn` for the caller, missing from an older API: off                        |
| `getJobWork`        | `willTellCustomer`, optional: a saved copy can be older                            |
| `closeJob`, preview | Same shape, only the words of the 409                                              |
