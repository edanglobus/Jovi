# Shape: softer blue buttons

Edan, 2026-12-22: "can we make the blue buttons lighter blue? and make them less aggressive?"

The strong blue (`accent` `#2F5BEA` with white text) is left only in the v3 buttons: the old web kit's
`Button`, the setup pages' `authStyles.button`, the phone's `LegacyButton` and the crash screen.

| Look                      | Fill      | Text      | Contrast |
| ------------------------- | --------- | --------- | -------- |
| Before                    | `#2F5BEA` | `#FFFFFF` | 5.4      |
| Now, `accentFill` + `Ink` | `#D1E0FF` | `#0040C1` | 6.3      |

- White text on a lighter blue fails WCAG AA, so the text turns deep blue. Both are v4's
  `brand/100` and `brand/800`
- `accent` stays for links, selection, charts and status: only button fills change
- The phone's `tinted` (second action) was pale blue too, and the two sit side by side on five screens.
  It turns white with a hairline, like the web's Cancel, so the main action still stands out
- The v4 white buttons (B364) do not change. A page that moves to v4 gets them, and B355 deletes
  the two colors here with the rest of `legacy`
