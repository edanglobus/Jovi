# Shape: one button beside a row (B1025)

Edan, 2027-01-02: "Can we do all over the app mobile and web both tech and owner, that the change button will be designed nicer?"
Picture 75 showed the blue word and three others. Edan chose **B, line and pencil**.

## Decisions

- One shared `RowButton` in `@jovi/ui` and `@jovi/ui/web`: a pill with a thin line, a small icon and the word, in ink, not blue
- The icon says what the press does: a pencil changes (Change, Edit), a plus adds (Add), a check is done, two sheets copy all
- It stands beside a row or a page's title: New job, a job's page and its money, closing a job, a customer, days off, settings, the last step of the set-up
- It keeps the height of its row. The press area is 44 high on a phone
- Blue words stay for what goes somewhere or isn't about a row: Cancel, Show more, Try again, "The amount was different", and Edit inside a
  sentence at log in. The dark message after sending keeps its white word. Assign stays light blue: it is the next step
