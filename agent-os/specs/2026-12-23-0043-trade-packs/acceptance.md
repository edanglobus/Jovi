# Acceptance: trade packs for six more trades (B471, B488)

Each line becomes one test with the same words. Lists and names: `shape.md`.

## Packs

- [x] Given each trade key, when its pack is checked, then it passes `tradePackSchema`, names its own key, and no job type has a price
- [x] Given the trade keys, then they are locksmith, plumbing, electrical, heating and air, garage doors, appliance repair and other, in this order
- [x] Given each new trade, when its job types are read, then their keys, names, icons, minutes and order are the ones in `shape.md`, with Other last
- [x] Given the locksmith pack, then its job types are the same as before
- [x] Given "other", then its pack has no job types and still passes `tradePackSchema`
- [x] Given every pack, then each job type icon is one an owner may pick (`jobTypeIcons`)

## Icons

- [x] Given every pack icon and every job type icon, then each is a name in `JOB_TYPE_ICONS`, so the phone and the web can draw it
- [x] Given the name map, then each new name has a Lucide file in both packages and an import in the phone `Icon.tsx` and the web `JobTypeIcon.tsx`
- [x] Given the web's `Icon`, when it is built, then it ships none of the new icons, so they stay out of the first load

## Create a business

- [x] Given each trade with job types, when a business is created with it, then its job types are loaded in the pack's order
- [x] Given "other", when a business is created with it, then the answer is 201 with no job types, and the business has none
- [x] Given a business created with "other", when the same request is sent again, then the answer is the same business and still no job types
- [x] Given a business created with one trade, when the request is sent again with another trade, then the answer is the same business with the first trade's job types, and no second pack is loaded
- [x] Given a new business, when two requests with different trades come at the same moment, then only one pack is loaded
- [x] Given a trade that is not in the list, when a business is created, then the answer is 400 `validation_failed` and nothing is saved

## Confirm setup

- [x] Given a new business with nothing changed, when the owner confirms setup, then the answer is 200, `job_types_and_split` is done, `doneCount` is 1, and the other steps are unchanged
- [x] Given a new business that was not confirmed, when the owner reads get started, then `job_types_and_split` is still not done
- [x] Given a confirmed business, when the owner reads get started later, then the step is still done
- [x] Given a confirmed business, when the owner confirms again, then the answer is the same, the first time is kept, and no second audit row is written
- [x] Given the owner confirms, then the audit log has one row for `analytics.get_started` with the owner as actor
- [x] Given a confirmed business, when the owner hides the card, then `hidden` is true and the step stays done
- [x] Given a hidden card, when the owner confirms, then the step is done, `hidden` stays true and the first hide time is kept
- [x] Given a hidden and confirmed business, when the owner hides again, then the first hide time is kept and no audit row is written
- [x] Given a new business, when the owner confirms twice at the same moment, then both work and one audit row is written
- [x] Given a new business, when a confirm and a Hide come at the same moment, then the step is done and the card is hidden
- [x] Given business A is confirmed, when the owner of business B reads B's get started, then B's step is not done

## Web, today's job types step (B488)

- [x] Given nothing changed, when Continue is pressed, then setup is confirmed for that business and the invite step opens
- [x] Given a changed job type, when Continue is pressed, then it is saved first and setup is confirmed after
- [x] Given a job type that fails to save, when Continue is pressed, then setup is not confirmed and the page stays
- [x] Given the confirm fails, when Continue is pressed, then the invite step still opens
- [x] Given the confirm never answers, when Continue is pressed, then the invite step opens after 5 seconds

## Errors

- [x] Given `businessId` is missing or not a UUID, when setup is confirmed, then the answer is 400 `validation_failed` and nothing is saved

## Permissions

- [x] Given a tech or dispatcher of business A (no `business.manage`), when they confirm A's setup, then they get 403 `permission_denied` and nothing is saved
- [x] Given the owner lost `business.manage` after the token was issued, when they confirm, then they get 403 (checked live)
- [x] Given the owner of business B, when they confirm business A's setup, then they get 404 `not_found` and A is not confirmed
- [x] Given the new database function, then only `jovi_api` may run it

## Out of scope

- The new setup screens: trade tiles, preview, ticks, techs or alone (B322, B472, B473)
- Drawing job type icons on any screen
- Counting a look at Settings > Job types with no save, or Finish later, as done
- Changing the trade later, a second trade, prices in packs
- Undoing a confirm
