# 00 Log in

Spec: F18 in `agent-os/product/reference/product-spec.md`, `agent-os/specs/2026-12-13-0840-login/`.
**Not from Figma.** Figma has no login frame (issue #26), so these are HTML mockups built from the
v3 tokens and approved by Edan on 2026-12-13. Source: `mockup.html` (render it to re-export; it
loads Geist 1.x from Google Fonts, so it needs network; images can shift slightly if Google
updates the font).
When a Figma frame exists, Figma wins and `design-sync` replaces this folder.

Everyone · Log in with a phone code, or with email or username and a password.

| Screen                                                     | What it shows                                                        | Size    |
| ---------------------------------------------------------- | -------------------------------------------------------------------- | ------- |
| [0.1 Welcome](0.1-welcome.png)                             | Product cards (offer, on the way, weekly share) and the two ways in  | 390x844 |
| [0.2 Email or username](0.2-email-or-username.png)         | One field takes email or username, password with show, SMS fallback  | 390x844 |
| [0.3 Wrong password](0.3-wrong-password.png)               | One neutral error; hint to log in by SMS and set a password in Me    | 390x844 |
| [0.4 Phone number](0.4-phone-number.png)                   | US +1 field, keyboard offers the number                              | 390x844 |
| [0.5 SMS code](0.5-sms-code.png)                           | 6 boxes, iOS fills the code from Messages, logs in at the 6th digit  | 390x844 |
| [0.6 Invited person, new to Jovi](0.6-invited-person.png)  | Invite link on a phone with no Jovi login: confirm the number by SMS | 390x844 |
| [0.7 Join another business](0.7-join-another-business.png) | Already logged in: one-tap Join sheet in the app, no login           | 390x844 |

Until B37 ships, 0.1 hides "Log in with email or username" and shows only "Continue with phone"
(B11). 0.2 and 0.3 come with B37, 0.6 and 0.7 with B38.

Sample data is trade-neutral ("Bright Home Services", AC service call), as Edan asked.
