# Shape: a helpful empty notifications panel on the web (B331)

The web bell's panel with no notices only says "No notifications yet". It should also say what will show up there, as the
phone does (`design/v4/empty-states/phone-notifications.png`, built in `2026-12-24-0642-phone-last-screens-v4`).

**Autopilot default, no web picture exists.** Edan's rule of 2026-12-18, as given to this run: fill a missing screen in
the existing style, he adjusts it later. It answers the question left open in `2026-12-25-1832-web-notices-and-dates`.

## The empty panel

1. `EmptyState` of `@jovi/ui/web`: bell icon, "No notifications yet" (the web's words today, WQ23), no body
2. Under it `GroupCard` "You hear from us when" with a `ListRow` per kind of notice

| Row                     | Line                                                        | Shows with     |
| ----------------------- | ----------------------------------------------------------- | -------------- |
| A tech takes a job      | Or nobody does in time, so you can send it on               | `job.view_all` |
| A job is closed         | With the amount the customer paid (only `balance.view_all`) | `job.view_all` |
| A tech gives a job back | So you can send it to someone else                          | `job.view_all` |
| You get a job offer     | Accept it or pass                                           | `job.accept`   |
| A job changes           | Or is canceled                                              | `job.accept`   |

- The words and the rule are the phone's as built (`hear.ts`), not the picture's: "A week is closed" is not sent, so it
  is not promised. An action held in any of the person's businesses counts. Display only, the API decides who gets what
- **No button.** The phone's "Choose what you hear about" opens its settings; the web has no such page
- **No icons in the rows.** `ListRow` has none, and this item adds nothing to `@jovi/ui`
- **Words and rule are copied** to the web's `en.ts` and `features/notifications/hear.ts`. The phone's live in
  `apps/mobile`, not `@jovi/shared`, and this is the second use (`global/reuse.md`: the third moves it down)
- Loading, failed, offline and unread stay as they are

## Touches

`apps/web/src/features/notifications`, `apps/web/src/i18n/en.ts`. No API route, no DB tables.
