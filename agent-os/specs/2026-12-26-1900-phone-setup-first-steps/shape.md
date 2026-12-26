# Shape: a new owner sets up a business on the phone, first steps (B473)

The parent spec is `2026-12-22-2340-setup-and-business-settings` (approved by Edan 2026-12-22, with the screens in
`design/v4/onboarding`). A person with no business sees only "Join a team" on the phone today, so an owner needs the web first.

- **In this PR**: step 1, the trade, and step 2, the name and phone. Then Today opens, where the Get started card leads to job
  types, the invite and the first job. All of those are on the phone already
- **Left for a second PR**: steps 3 to 5 and Ready as pages of the flow, and "Add logo" on the receipt. So the bar has two parts
- **One rule for both apps**: `makeBusiness` moves from the web's `business-steps.ts` to `@jovi/shared`: make it, refresh the session,
  save its phone. Each app keeps its own words. The web does the same as before
- **An offer, not a wall**: Today shows "Start your own business" over "Join a team". A tech who signed up before opening the link
  must not be pushed into making a business
- **From an invite**: while the join sheet is open Today doesn't offer setup. After "Not now" it does: the person has no other way on
- **Never two businesses**: the id is kept in the phone's secure storage before the first try, per person, until the business shows
  in the session. After a lost answer and a restart the same id goes again, and the API answers the saved business
- **Back** on step 2, the swipe too, goes to the trade and loses nothing. Once the business is made its trade can't change, so Back
  goes to Today. While it is being made nothing leaves
- **Known gap**: after a lost answer and a restart, a person who picks another trade gets the first one without a word. The web
  says so on step 3, so the phone does too once it has that step
- **Kit**: `TabPage` and `EditPage` take `steps` (the bar), and `ListRow` takes a trade's icon
